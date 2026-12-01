import { answerNornRequest, askNornQuestion, channelSpaceId, createPgSpawnableScenario, inTestTransaction, isSpawnOf, runHubCommand as run, startPgHubWorker } from "./agent-launch-postgres.fixture.mjs";
import { assert, channelHistory, mintAgentRunToken, MOCK_TOKEN, postChannelMessage, randomUUID, test } from "./agent-mention-spawn.fixture.mjs";

const program = source => `Run this review.\n\n\`\`\`norn run\n${source}\n\`\`\``;
const until = async (read, what) => {
  for (const deadline = Date.now() + 30_000; Date.now() < deadline;) {
    const value = await read();
    if (value) return value;
    await new Promise(resolve => setTimeout(resolve, 200));
  }
  throw new Error(`timed out waiting for ${what}`);
};

test("a program in a message asks an Agent, takes its typed answer, and tells the conversation how it ended", async () => {
  const ownerId = `norn-${randomUUID()}`;
  const worker = await startPgHubWorker({ vars: { XMATRIX_MOCK_AUTH_TOKEN: MOCK_TOKEN, XMATRIX_MOCK_AUTH_USER_ID: ownerId,
    XMATRIX_MOCK_AUTH_EMAIL: "norn@example.com", XMATRIX_MOCK_AUTH_NAME: "Norn" } });
  let daemon;
  try {
    const scenario = await createPgSpawnableScenario(worker, { agentName: "codex" });
    ({ daemon } = scenario);
    const { channelId, registration } = scenario;
    const messages = async () => (await channelHistory(worker, MOCK_TOKEN, channelId, 50)).messages;
    // Mock authentication creates no account row, and a person is found by the name their account carries.
    await inTestTransaction(tx => tx.query({ text: `INSERT INTO control.auth_users (id,name,email,handle,profile_version,created_at,updated_at)
      VALUES ($1,'Norn','norn@example.com','norn',1,now(),now()) ON CONFLICT (id) DO NOTHING`, values: [ownerId] }));
    const answer = (ref, body, token = MOCK_TOKEN) => worker.fetch(`/api/channels/${channelId}/norn-requests/${ref}/answer`,
      { method: "POST", headers: { Authorization: `Bearer ${token}`, "content-type": "application/json" }, body: JSON.stringify(body) });

    // A program that does not check starts nothing, and its author reads where it is wrong.
    const wrong = (await postChannelMessage(worker, MOCK_TOKEN, channelId, program(`run(@codex, "Review")`))).message;
    const refusal = await until(async () => (await messages()).find(message => message.replyToMessageId === wrong.messageId), "the refusal");
    assert.match(refusal.body, /The program was not started/u);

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
    assert.match(delivery.body, /verdict = Sound \| Flawed\(string\)/u);
    const spawn = await daemon.inbox.waitFor(message => message.type === "machine_spawn_agent" &&
      message.channelId === channelId && isSpawnOf(message, registration), "the holder's spawn");
    const runToken = await mintAgentRunToken(worker, daemon, spawn, channelId);

    // It reads its request before its first turn, not the conversation the program was written in.
    const context = await (await worker.fetch(`/api/channels/${channelId}/launch-context?startedFor=${encodeURIComponent(delivery.messageId)}`,
      { headers: { Authorization: `Bearer ${runToken}` } })).json();
    assert.match(context.startedForPrompt, /Review the design/u);
    assert.doesNotMatch(context.text ?? "", /Run this review/u);
    // The Run the delivery started holds the request; nobody else answers it.
    const listed = await run(worker, runToken, ["requests"]);
    assert.match(listed.stdout, new RegExp(`You hold:\\n  ${requestRef}\\t`, "u"));
    const humanRefused = await answerNornRequest(worker, MOCK_TOKEN, requestRef, "Sound");
    assert.equal(humanRefused.status, 403);
    assert.match(humanRefused.body.error, /Agent Run/u);
    const outside = await answerNornRequest(worker, runToken, requestRef, "Fine");
    assert.match(outside.body.refusal, /The report must be verdict/u);
    // The Run asks a person via the Run-scoped request API (called by `⟦say confirm|choose|ask …⟧`):
    // the question is a card for them, silence has the meaning the Run gave it, and the answer comes back to the Run.
    const badChoice = await askNornQuestion(worker, runToken, { verb: "choose", who: "@Norn", question: "Which path?", options: ["fast"] });
    assert.equal(badChoice.status, 400);
    assert.match(badChoice.body.refusal, /two or more different options/u);
    const goodConfirm = await askNornQuestion(worker, runToken, { verb: "confirm", who: "@Norn", question: "Use the fast path?", by: "1d", otherwise: "No" });
    assert.equal(goodConfirm.status, 200);
    const question = await until(async () => (await messages()).find(message =>
      message.messageResidual?.appMetadata?.nornRequest?.text === "Use the fast path?"), "the Run's question");
    assert.equal((await (await answer(question.messageResidual.appMetadata.nornRequest.ref, { outcome: "answered", text: "Yes" })).json()).status, "completed");
    const back = await until(async () => (await messages()).find(message => /^@codex:\d+ The program finished: Answered\(Yes\)$/u.test(message.body)),
      "the answer coming back to the Run");
    assert.ok((await messages()).some(message => message.body.startsWith("codex asks Norn:\n\n```norn run\nswitch confirm")), back.body);

    const answered = await answerNornRequest(worker, runToken, requestRef, "Flawed(\"no owner on failure\")");
    assert.equal(answered.status, 200);
    assert.equal(answered.body.status, "completed");
    const alreadyEnded = await answerNornRequest(worker, runToken, requestRef, "Sound");
    assert.equal(alreadyEnded.status, 409);
    assert.match(alreadyEnded.body.error, /already ended/u);

    const ended = await until(async () => (await messages()).find(message =>
      message.replyToMessageId === sent.messageId && message.body.startsWith("The program finished")), "the program's end");
    assert.equal(ended.body, "The program finished: no owner on failure");
    // The Run was started for that one request: once it has ended, its Machine is told to stop it.
    const stop = await daemon.inbox.waitFor(message => message.type === "machine_stop_agent" && message.runId === spawn.runId, "the holder's stop");
    assert.equal(stop.runId, spawn.runId);

    // A request of a person is a card that waits on them: found by name, answered by them alone, closed with its outcome.
    const asked = (await postChannelMessage(worker, MOCK_TOKEN, channelId, program(`switch confirm(@Norn, "Ship the release?", ~about="4.2")->wait {
| Answered(Yes) => "shipped"
| Answered(No) => "held"
| other => fail(other)
}`))).message;
    const card = await until(async () => (await messages()).find(message =>
      message.replyToMessageId === asked.messageId && message.messageResidual?.appMetadata?.nornRequest), "the request card");
    const request = card.messageResidual.appMetadata.nornRequest;
    assert.deepEqual([request.verb, request.holder, request.holderUserId, request.text, request.about, card.body.split("\n")[0]],
      ["confirm", "@Norn", ownerId, "Ship the release?", "4.2", "@Norn Ship the release?"]);
    // An Agent Run does not answer for a person, and an answer of the wrong kind is refused with the request left open.
    assert.ok([401, 403].includes((await answer(request.ref, { outcome: "answered", text: "Yes" }, runToken)).status));
    assert.match((await (await answer(request.ref, { outcome: "answered", text: "Maybe" })).json()).refusal, /Yes/u);
    assert.equal((await (await answer(request.ref, { outcome: "answered", text: "Yes" })).json()).status, "completed");
    assert.equal((await answer(request.ref, { outcome: "answered", text: "No" })).status, 404);
    const shipped = await until(async () => (await messages()).find(message =>
      message.replyToMessageId === asked.messageId && message.body.startsWith("The program finished")), "the program's end");
    assert.equal(shipped.body, "The program finished: shipped");
    const closed = await until(async () => (await messages()).find(message =>
      message.messageId === card.messageId && message.commandResult?.notes?.length), "the card's outcome");
    assert.equal(closed.commandResult.notes[0].text, "@Norn answered: Yes");

    // A name nobody here answers to ends the request at once, with the reason, and the program goes on from that.
    const nobody = (await postChannelMessage(worker, MOCK_TOKEN, channelId, program(`switch ask(@Nemo, "Anyone?")->wait {
| Broke(why) => why
| other => fail(other)
}`))).message;
    const unreached = await until(async () => (await messages()).find(message =>
      message.replyToMessageId === nobody.messageId && message.body.startsWith("The program finished")), "the unreachable request's end");
    assert.equal(unreached.body, "The program finished: Nobody named @Nemo can read this conversation");

    // A single message can carry multiple `norn run` (and `norn 1 run`) blocks: each runs independently and replies to that message.
    const multi = (await postChannelMessage(worker, MOCK_TOKEN, channelId, [
      "Run two confirmations in one message.",
      "",
      "```norn run first",
      `switch confirm(@Norn, "Approve batch A?")->wait { | Answered(Yes) => "batch-a-ok" | other => fail(other) }`,
      "```",
      "",
      "```norn",
      `ask(@Norn, "shown only, not started")->wait`,
      "```",
      "",
      "```norn 1 run second",
      `switch confirm(@Norn, "Approve batch B?")->wait { | Answered(Yes) => "batch-b-ok" | other => fail(other) }`,
      "```",
    ].join("\n"))).message;
    const multiCards = await until(async () => {
      const found = (await messages()).filter(message =>
        message.replyToMessageId === multi.messageId && message.messageResidual?.appMetadata?.nornRequest);
      return found.length === 2 ? found : null;
    }, "both cards from the multi-program message");
    const spaceId = await channelSpaceId(channelId);
    const statusBefore = await (await worker.fetch(
      `/api/spaces/${encodeURIComponent(spaceId)}/norn-programs/${encodeURIComponent(multi.messageId)}`,
      { headers: { Authorization: `Bearer ${MOCK_TOKEN}` } },
    )).json();
    assert.equal(statusBefore.programs.length, 2);
    assert.deepEqual(statusBefore.programs.map(entry => [entry.blockIndex ?? 0, entry.state]), [[0, "running"], [1, "running"]]);
    assert.equal(statusBefore.program.blockIndex ?? 0, 0);
    for (const multiCard of multiCards) {
      assert.equal((await (await answer(multiCard.messageResidual.appMetadata.nornRequest.ref, { outcome: "answered", text: "Yes" })).json()).status, "completed");
    }
    const multiEnds = await until(async () => {
      const found = (await messages()).filter(message =>
        message.replyToMessageId === multi.messageId && message.body.startsWith("The program finished:"));
      return found.length === 2 ? found : null;
    }, "both end reports from the multi-program message");
    assert.deepEqual(multiEnds.map(entry => entry.body).sort(), [
      "The program finished: batch-a-ok",
      "The program finished: batch-b-ok",
    ]);

    // When one block in a multi-block message fails to check, valid siblings still start and the failure is reported.
    const partial = (await postChannelMessage(worker, MOCK_TOKEN, channelId, [
      "```norn run broken",
      `ask(@Norn, "missing wait")`,
      "```",
      "",
      "```norn run valid",
      `switch ask(@Nemo, "Who?")->wait { | Broke(why) => why | other => fail(other) }`,
      "```",
    ].join("\n"))).message;
    const partialNotice = await until(async () => (await messages()).find(message =>
      message.replyToMessageId === partial.messageId && message.body.startsWith("Started 1 of 2 programs")), "the partial-start notice");
    assert.match(partialNotice.body, /Block 1 \(`broken`\)/u);
    const partialEnd = await until(async () => (await messages()).find(message =>
      message.replyToMessageId === partial.messageId && message.body.startsWith("The program finished:")), "the valid sibling's end");
    assert.equal(partialEnd.body, "The program finished: Nobody named @Nemo can read this conversation");
    const partialStatus = await (await worker.fetch(
      `/api/spaces/${encodeURIComponent(spaceId)}/norn-programs/${encodeURIComponent(partial.messageId)}`,
      { headers: { Authorization: `Bearer ${MOCK_TOKEN}` } },
    )).json();
    assert.deepEqual(partialStatus.programs.map(entry => [entry.blockIndex, entry.state]), [[1, "completed"]]);
  } finally {
    daemon?.ws.close();
    await worker.stop();
  }
});
