import assert from "node:assert/strict";
import test from "node:test";
import { HARNESS_QUESTIONNAIRE_KIND, HUB_ROUTES } from "@xmatrix/protocol";
import { runAgentConnection } from "./agent-mention-spawn.fixture.mjs";
import { admitRegisteredSpawn, askNornQuestion, connectAgent, createPgSpawnableScenario, inTestTransaction,
  launchScenarioRun, MOCK_TOKEN, postChannelMessage, randomUUID, startMockUserHubWorker } from "./agent-launch-postgres.fixture.mjs";

async function exerciseCards(first) {
  const owner = randomUUID();
  const email = `cards-${first}-${owner.slice(0, 8)}@example.com`;
  const handle = `cards-${first}-${owner.slice(0, 8)}`;
  const worker = await startMockUserHubWorker({ id: owner, email, name: "Cards",
    vars: { XMATRIX_SECRET_CATALOG_KEY: "test-cards-only" } });
  let scenario, agent;
  try {
    scenario = await createPgSpawnableScenario(worker, { agentName: "codex" });
    const { channelId, spaceId, daemon } = scenario;
    const query = (text, values = [channelId]) => inTestTransaction(tx => tx.query({ text, values }));
    await query(`INSERT INTO control.auth_users (id,name,email,handle,profile_version,created_at,updated_at)
      VALUES ($1,'Cards',$2,$3,1,now(),now()) ON CONFLICT (id) DO NOTHING`, [owner, email, handle]);
    const { command, token, body } = await launchScenarioRun(worker, scenario);
    agent = await connectAgent(worker, body, token);
    const call = async (path, payload, bearer = MOCK_TOKEN, method = "POST") => {
      const res = await worker.fetch(path, { method, headers: { Authorization: `Bearer ${bearer}`,
        "content-type": "application/json" }, body: JSON.stringify(payload) });
      assert.equal(res.status, 200, path + " " + await res.clone().text());
      return res.json();
    };
    const batchRefs = ["chosen", "untouched"];
    if (first === "batch") batchRefs.push(...Array.from({ length: 13 }, (_, i) => `alias-${i}`));
    const refs = [...batchRefs, "one-run", "previous"];
    for (const secretRef of refs) await call(HUB_ROUTES.space_secrets(spaceId),
      { secretRef, value: "test-only-value", access: "ask" }, MOCK_TOKEN, "PUT");
    const card = async payload => {
      const { messageId, request } = await call(HUB_ROUTES.secret_requests, payload, token);
      return { messageId, ...request };
    };
    const batch = await card({ access: "auto", secretRefs: batchRefs });
    const individual = await card({ secretRef: "one-run" });
    const approve = input => call(HUB_ROUTES.secret_request_fulfill, input);
    await approve(await card({ secretRef: "previous" }));
    const native = first === "questionnaire" && (await postChannelMessage(worker, token, channelId, "Select", {
      launch: false, metadata: { kind: HARNESS_QUESTIONNAIRE_KIND, requestKey: "old-request",
        questions: [{ id: "branch", label: "Pick", options: [{ id: "o1", label: "blue" }] }] },
    })).message.messageId;
    const choice = "Option A + Apache-2.0";
    const asked = await askNornQuestion(worker, token, { verb: "choose", who: "@Cards", question: "Which license?",
      options: [choice, "Option B + BSD-3-Clause"] });
    assert.equal(asked.status, 200, JSON.stringify(asked.body));
    let request;
    for (let n = 0; !request && n < 100; n++) {
      [request] = await query("SELECT request_ref FROM data.norn_requests WHERE channel_id=$1 AND delivered_at IS NOT NULL");
      if (!request) await new Promise(resolve => setTimeout(resolve, 25));
    }
    assert.ok(request);
    const choose = () => call(HUB_ROUTES.channel_norn_request_answer(channelId, request.request_ref),
      { outcome: "answered", text: choice });
    const grant = () => approve({ ...batch, secretRefs: ["chosen"] });
    agent.ws.close();
    await query("UPDATE data.runs SET status='exited',finished_at=clock_timestamp() WHERE run_id=$1", [command.runId]);
    await query("UPDATE data.instances SET status='offline',rest_state='sleeping' WHERE instance_id=$1", [command.instanceId]);
    if (first === "choice") assert.equal((await choose()).status, "completed");
    else if (first === "batch") {
      await assert.rejects(approve({ ...batch, secretRefs: ["one-run"] }), /run_not_found/u);
      await assert.rejects(approve({ ...individual, messageId: batch.messageId }), /run_not_found/u);
      await query("UPDATE data.instances SET rest_state='stopped' WHERE instance_id=$1", [command.instanceId]);
      await assert.rejects(grant(), /run_not_found/u);
      await query("UPDATE data.instances SET rest_state='sleeping' WHERE instance_id=$1", [command.instanceId]);
      await Promise.all([grant(), grant()]);
    } else if (native) {
      await call(HUB_ROUTES.channel_block_answer(channelId, native), { answers: { branch: ["blue"] } });
    } else await approve(individual);
    const wake = await daemon.inbox.waitFor(frame => frame.type === "machine_spawn_agent" &&
      frame.instanceId === command.instanceId && frame.runId !== command.runId, "card resumes original instance");
    assert.equal(wake.resume, true);
    if (first === "choice") assert.ok(wake.prompt.includes(choice), wake.prompt);
    if (native) assert.ok(wake.prompt.includes("blue"), wake.prompt);
    assert.ok(!wake.prompt.includes("test-only-value"));
    const resumed = await admitRegisteredSpawn(worker, daemon, wake);
    agent = await connectAgent(worker, { ...runAgentConnection(wake, channelId, scenario),
      capabilities: ["agent_inbox_frame", "agent_inbox_instructions_v1"] }, resumed);
    if (native) {
      const replay = await agent.inbox.waitFor(f => f.type === "channel_message_received" &&
        f.message.messageId === wake.sourceMessageId, "replay as the same work item, never a new permission");
      assert.ok(replay.prompt.includes("blue"));
      assert.equal(replay.message.metadata?.requestKey, undefined);
    }
    if (first !== "batch") await grant();
    if (first !== "approval") await approve(individual);
    if (first !== "choice") assert.equal((await choose()).status, "completed");
    const status = await call(HUB_ROUTES.secret_request_status, individual);
    assert.equal(status.readable, true);
    const receipts = await query("SELECT source_block_id FROM data.agent_inbox WHERE channel_id=$1 AND wake_kind='settings-ready'");
    assert.deepEqual(receipts.map(row => row.source_block_id).sort(), [batch.messageId, individual.messageId].sort());
    const { secrets } = await call(HUB_ROUTES.run_secrets, { valuesOmitted: true }, resumed);
    assert.deepEqual(secrets.filter(s => s.readable).map(s => s.secretRef).sort(), ["chosen", "one-run"]);
    assert.equal(secrets.find(s => s.secretRef === "one-run").access, "ask");
    assert.equal((await query("SELECT count(*)::int AS n FROM data.agent_reborn_intents WHERE channel_id=$1"))[0].n, 1);
    if (first === "approval") {
      await call(HUB_ROUTES.space_secrets(spaceId), { secretRef: "one-run", value: "rotated" }, MOCK_TOKEN, "PUT");
      assert.equal((await approve(individual)).readable, false, "replay cannot extend approval past rotation");
    }
  } finally {
    agent?.ws.close();
    scenario?.daemon.ws.close();
    await worker.stop();
  }
}
for (const first of ["choice", "approval", "batch", "questionnaire"]) test(`existing cards after sleep, ${first} first`, () => exerciseCards(first));
