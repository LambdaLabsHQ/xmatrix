import {
  assert,
  channelHistory,
  json,
  MOCK_TOKEN,
  postChannelMessage,
  randomUUID,
  test,
} from "./agent-mention-spawn.fixture.mjs";
import { connectDaemon, createClosedChannel, createRoutableAgent, homeSpaceId, REGISTERED_DAEMON_CAPABILITIES,
  startPgHubWorker, testMachine } from "./agent-launch-postgres.fixture.mjs";
import { createFileScopedHubWorker } from "./e2e-utils.mjs";
import { Client } from "pg";

const ABOUT_PRIMARY_TOKEN = `channel-about-primary-${randomUUID()}`;
const ABOUT_FALLBACK_TOKEN = `channel-about-fallback-${randomUUID()}`;
const sharedAboutWorker = createFileScopedHubWorker({}, () =>
  startPgHubWorker({
    vars: {
      XMATRIX_MOCK_AUTH_USERS: JSON.stringify({
        [ABOUT_PRIMARY_TOKEN]: {
          id: `channel-about-e2e-${randomUUID()}`,
          email: "channel-about-e2e@example.com",
          name: "Channel About E2E",
        },
        [ABOUT_FALLBACK_TOKEN]: {
          id: `channel-about-fallback-${randomUUID()}`,
          email: "channel-about-fallback@example.com",
          name: "Channel About Fallback",
        },
      }),
    },
  }));

async function channelRowCount(connectionString, channelId) {
  const client = new Client({ connectionString });
  await client.connect();
  try {
    const result = await client.query("SELECT count(*)::integer AS count FROM data.channels WHERE channel_id=$1",
      [channelId]);
    return result.rows[0].count;
  } finally { await client.end(); }
}

// Every worker runs the singleton Launch coordinator, which claims every
// eligible Launch in its database. Sharing one database once let a concurrent
// test's coordinator claim another suite's fresh Launch, settle it
// daemon-offline (its daemon socket lives in the other worker) and defer it 30s.
test("concurrent PostgreSQL test workers never share the database their Launch coordinators claim from", async () => {
  const userId = `pg-worker-isolation-e2e-${randomUUID()}`;
  const vars = { XMATRIX_MOCK_AUTH_TOKEN: MOCK_TOKEN, XMATRIX_MOCK_AUTH_USER_ID: userId,
    XMATRIX_MOCK_AUTH_EMAIL: "pg-worker-isolation-e2e@example.com", XMATRIX_MOCK_AUTH_NAME: "PG Worker Isolation" };
  const [first, second] = await Promise.all([startPgHubWorker({ vars }), startPgHubWorker({ vars })]);
  try {
    assert.notEqual(first.postgresUrl, second.postgresUrl);
    const created = await json(await first.fetch("/api/channels", {
      method: "POST",
      headers: { Authorization: `Bearer ${MOCK_TOKEN}`, "content-type": "application/json" },
      body: JSON.stringify({ spaceId: await homeSpaceId(first), mode: "closed", name: `pg-worker-isolation-${randomUUID()}`, access: [] }),
    }));
    assert.equal(await channelRowCount(first.postgresUrl, created.channel.id), 1);
    assert.equal(await channelRowCount(second.postgresUrl, created.channel.id), 0);
  } finally {
    await Promise.all([first.stop(), second.stop()]);
  }
});

// A conversation's About is one text task on the Machine of someone who reads the conversation:
// the harness is handed that conversation and nothing else, and xMatrix writes its answer.
test("a conversation's About is written by xMatrix from one text task that reads only that conversation", async () => {
  const worker = await sharedAboutWorker.get();
  let daemon;
  try {
    const token = ABOUT_PRIMARY_TOKEN;
    const auth = { Authorization: `Bearer ${token}` };
    const { hostId, machineId } = testMachine("channel-about");
    const root = await createClosedChannel(worker, `channel-about-root-${randomUUID()}`, token);
    const language = await worker.fetch(`/api/spaces/${encodeURIComponent(root.spaceId)}`, {
      method: "PATCH", headers: { ...auth, "content-type": "application/json" },
      body: JSON.stringify({ metadata: { locale: { defaultLocale: "zh-CN", supportedLocales: ["zh-CN", "en"] } } }),
    });
    assert.equal(language.status, 200, await language.clone().text());
    daemon = await connectDaemon(worker, { machineId, hostId,
      capabilities: [...REGISTERED_DAEMON_CAPABILITIES, "machine_text_task_v1", "machine_quota_probe_v2"] }, token);
    await createRoutableAgent(worker, { token, spaceId: root.spaceId, name: `channel-about-${randomUUID()}`, machineId, hostId });
    const foreign = await createClosedChannel(worker, `foreign-${randomUUID()}`, token);
    await postChannelMessage(worker, token, foreign.id, "Foreign plan nobody else may read");

    const task = (prefix, label) => daemon.inbox.waitFor((message) => message.type === "machine_text_task" &&
      message.requestId.startsWith(`channel-about:${root.id}:${prefix}`), label);
    const answer = async (command, text) => {
      daemon.ws.send(JSON.stringify({ type: "machine_text_task_result", requestId: command.requestId,
        result: { presetId: command.presetId, status: "completed", text },
        ...(command.relayLease ? { relayLease: command.relayLease } : {}) }));
      await daemon.inbox.waitFor((message) => message.type === "machine_command_completion_acked" &&
        message.requestId === command.requestId, `answer to ${command.requestId}`);
    };
    const revisions = async () => (await json(await worker.fetch(
      `/api/channels/${encodeURIComponent(root.id)}/metadata-history`, { headers: auth }))).revisions;

    // The fifth message reads the conversation; a named one is not renamed.
    const firstTask = task("0:5:summary:", "the About task for the fifth message");
    const evidence = [];
    for (let index = 1; index <= 5; index += 1) {
      evidence.push((await postChannelMessage(worker, token, root.id, `Channel About evidence ${index}`)).message);
    }
    const first = await firstTask;
    assert.equal(first.presetId, "codex");
    assert.match(first.input, /Channel About evidence 1[\s\S]*Channel About evidence 5/u);
    assert.doesNotMatch(first.input, /Foreign plan/u, "another conversation never reaches the harness");
    assert.match(first.instruction, /Simplified Chinese/u, "the Space's language, not the conversation's");
    assert.deepEqual((await channelHistory(worker, token, root.id)).messages.map((message) => message.messageId),
      evidence.map((message) => message.messageId), "asking for the About posts nothing");

    const summary = "自动整理频道 About 的端到端验证。";
    await answer(first, `\`\`\`json\n${JSON.stringify({ summary, name: "Not asked for" })}\n\`\`\``);
    const [written] = await revisions();
    assert.equal(written.summary, summary);
    assert.equal(written.name, root.name, "a name nobody asked for is not written");
    assert.equal(written.source_json.kind, "about_task");
    assert.equal(written.source_json.taskId, first.requestId);
    const [listed] = (await json(await worker.fetch(`/api/channels?familyOfChannelId=${encodeURIComponent(root.id)}`,
      { headers: auth }))).channels;
    assert.deepEqual(listed.summarySource, { author: { kind: "task", agentName: "codex" },
      generatedAt: listed.summarySource.generatedAt, throughSequence: 5 });

    // A person's change made after a reading stands; that reading's answer is not written.
    const secondTask = task("1:10:summary:", "the About task for the tenth message");
    for (let index = 6; index <= 10; index += 1) {
      await postChannelMessage(worker, token, root.id, `Channel About evidence ${index}`);
    }
    const second = await secondTask;
    const renamed = await worker.fetch(`/api/channels/${encodeURIComponent(root.id)}`, {
      method: "PATCH", headers: { ...auth, "content-type": "application/json" },
      body: JSON.stringify({ name: `renamed-${randomUUID()}` }),
    });
    assert.equal(renamed.status, 200, await renamed.clone().text());
    await answer(second, JSON.stringify({ summary: "An About read before the rename" }));
    const [afterRename] = await revisions();
    assert.equal(afterRename.source_json.kind, "edit");
    assert.equal(afterRename.summary, summary);

    // Asking for it again reads the conversation anew.
    const askedTask = task("2:10:summary:", "the About task asked for");
    const asked = await worker.fetch(`/api/spaces/${encodeURIComponent(root.spaceId)}/channel-about`, {
      method: "POST", headers: { ...auth, "content-type": "application/json" }, body: JSON.stringify({ channelId: root.id }),
    });
    assert.equal(asked.status, 200, await asked.clone().text());
    assert.deepEqual(await asked.json(), { accepted: true });
    await answer(await askedTask, JSON.stringify({ summary: "频道 About 已按最新消息重写。" }));
    assert.equal((await revisions())[0].summary, "频道 About 已按最新消息重写。");
  } finally {
    if (daemon) daemon.ws.close();
  }
});

// When the first eligible Machine fails a channel-about task (e.g. expired OAuth),
// Hub falls back once to another Machine so auto-naming still succeeds, and the
// failed registration's breaker keeps subsequent tasks on the healthy Machine.
test("a failed About task falls back once to another Machine and trips the failing one", async () => {
  const worker = await sharedAboutWorker.get();
  let firstDaemon, secondDaemon;
  try {
    const token = ABOUT_FALLBACK_TOKEN;
    const auth = { Authorization: `Bearer ${token}` };
    const spaceId = await homeSpaceId(worker, token);
    const caps = [...REGISTERED_DAEMON_CAPABILITIES, "machine_text_task_v1", "machine_quota_probe_v2"];
    const firstMachine = { machineId: `machine:0001-failing-${randomUUID()}`, hostId: "failing-host" };
    const secondMachine = { machineId: `machine:9999-healthy-${randomUUID()}`, hostId: "healthy-host" };
    firstDaemon = await connectDaemon(worker, { ...firstMachine, capabilities: caps }, token);
    secondDaemon = await connectDaemon(worker, { ...secondMachine, capabilities: caps }, token);
    await createRoutableAgent(worker, { token, spaceId, name: `failing-${randomUUID()}`, ...firstMachine });
    await createRoutableAgent(worker, { token, spaceId, name: `healthy-${randomUUID()}`, ...secondMachine });

    const created = await json(await worker.fetch("/api/channels", {
      method: "POST", headers: { ...auth, "content-type": "application/json" },
      body: JSON.stringify({ spaceId, mode: "closed", name: "machine:failing raw title",
        metadata: { createdBy: "web", autoName: true }, access: [] }),
    }));
    const channelId = created.channel.id;
    const waitTask = (daemon, prefix, label) => daemon.inbox.waitFor((message) => message.type === "machine_text_task" &&
      message.requestId.startsWith(`channel-about:${channelId}:${prefix}`), label);
    const report = async (daemon, command, result) => {
      daemon.ws.send(JSON.stringify({ type: "machine_text_task_result", requestId: command.requestId, result,
        ...(command.relayLease ? { relayLease: command.relayLease } : {}) }));
      await daemon.inbox.waitFor((message) => message.type === "machine_command_completion_acked" &&
        message.requestId === command.requestId, `ack for ${command.requestId}`);
    };

    const initialTask = waitTask(firstDaemon, "0:1:name:", "first attempt on first machine");
    const fallbackTask = waitTask(secondDaemon, "0:1:name:", "fallback retry on second machine");
    await postChannelMessage(worker, token, channelId, "Investigate why channel title did not auto-update");
    const initial = await initialTask;
    await report(firstDaemon, initial, { presetId: initial.presetId, status: "failed", reason: "exit 1" });

    const retry = await fallbackTask;
    assert.ok(retry.requestId.endsWith(":retry"), "fallback carries bounded :retry marker");
    await report(secondDaemon, retry, { presetId: retry.presetId, status: "completed",
      text: JSON.stringify({ summary: "Auto-title fallback summary", name: "Channel auto-title fix" }) });
    const revisions = (await json(await worker.fetch(
      `/api/channels/${encodeURIComponent(channelId)}/metadata-history`, { headers: auth }))).revisions;
    assert.equal(revisions[0].name, "Channel auto-title fix");
    assert.equal(revisions[0].summary, "Auto-title fallback summary");

    // Next manual refresh goes straight to the healthy machine without hitting the tripped first machine.
    const nextTask = waitTask(secondDaemon, "1:1:name:", "subsequent task skips tripped machine");
    const asked = await worker.fetch(`/api/spaces/${encodeURIComponent(spaceId)}/channel-about`, {
      method: "POST", headers: { ...auth, "content-type": "application/json" }, body: JSON.stringify({ channelId }),
    });
    assert.equal(asked.status, 200, await asked.clone().text());
    const next = await nextTask;
    assert.ok(!next.requestId.endsWith(":retry"), "healthy machine is selected directly on the first attempt");
    await report(secondDaemon, next, { presetId: next.presetId, status: "completed",
      text: JSON.stringify({ summary: "Refreshed summary", name: "Channel auto-title fix" }) });

    // If an auto-named channel's #1 fails on every Machine, message #2 catches up and #3 dedupes while in flight.
    const missed = (await json(await worker.fetch("/api/channels", {
      method: "POST", headers: { ...auth, "content-type": "application/json" },
      body: JSON.stringify({ spaceId, mode: "closed", name: "machine:raw missed #1",
        metadata: { createdBy: "web", autoName: true }, access: [] }),
    }))).channel.id;
    const waitMissed = (daemon, prefix, label) => daemon.inbox.waitFor((message) => message.type === "machine_text_task" &&
      message.requestId.startsWith(`channel-about:${missed}:${prefix}`), label);
    const m1First = waitMissed(secondDaemon, "0:1:name:", "missed #1 attempt 1");
    const m1Retry = waitMissed(firstDaemon, "0:1:name:", "missed #1 fallback");
    await postChannelMessage(worker, token, missed, "First message whose About fails everywhere");
    await report(secondDaemon, await m1First, { presetId: "codex", status: "failed", reason: "transient" });
    await report(firstDaemon, await m1Retry, { presetId: "codex", status: "failed", reason: "transient" });

    const m2Catchup = waitMissed(firstDaemon, "0:2:name:", "catch-up on #2");
    await postChannelMessage(worker, token, missed, "Second message triggers About catch-up");
    const catchup = await m2Catchup;
    // While #2's catch-up is leased, #3 must not issue a duplicate text task.
    await postChannelMessage(worker, token, missed, "Third message while #2 is still running");
    await report(firstDaemon, catchup, { presetId: catchup.presetId, status: "completed",
      text: JSON.stringify({ summary: "Caught up after missed #1", name: "Recovered auto-title" }) });
    const missedRevisions = (await json(await worker.fetch(
      `/api/channels/${encodeURIComponent(missed)}/metadata-history`, { headers: auth }))).revisions;
    assert.equal(missedRevisions[0].name, "Recovered auto-title");
    assert.equal(missedRevisions[0].summary, "Caught up after missed #1");
  } finally {
    if (firstDaemon) firstDaemon.ws.close();
    if (secondDaemon) secondDaemon.ws.close();
  }
});
