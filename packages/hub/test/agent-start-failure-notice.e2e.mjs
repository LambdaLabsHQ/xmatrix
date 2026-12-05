import { describe } from "node:test";
import { createFileScopedHubWorker } from "./e2e-utils.mjs";
import { startMockUserHubWorker } from "./agent-launch-postgres.fixture.mjs";
import {
  assert,
  connectAgent,
  json,
  MOCK_TOKEN,
  randomUUID,
  runAgentConnection,
  sleep,
  test,
  waitForChannelHistoryMessage,
} from "./agent-mention-spawn.fixture.mjs";
import {
  createPgSpawnableScenario,
  inTestTransaction,
  isSpawnOf,
  launchScenarioRun,
  postAutoLaunch,
  sendSpawnResult,
} from "./agent-launch-postgres.fixture.mjs";

/** The Hub's note about one Run on the summon that started it, once it lands. */
async function runNote(worker, auth, channelId, runId, label) {
  const headers = { ...auth, "content-type": "application/json" };
  const sourceMessageId = (await diagnosedLaunch(worker, headers, runId)).sourceMessageId;
  const message = await waitForChannelHistoryMessage(worker, MOCK_TOKEN, channelId,
    (candidate) => candidate.messageId === sourceMessageId &&
      (candidate.commandResult?.notes ?? []).some((note) => note.runId === runId), label);
  return { message, notes: message.commandResult.notes.filter((note) => note.runId === runId) };
}

async function diagnosedLaunch(worker, headers, runId) {
  const diagnosis = await json(await worker.fetch("/api/invocations/diagnostics", {
    method: "POST", headers, body: JSON.stringify({ runId }),
  }));
  return diagnosis.launches.find(value => value.runId === runId);
}

const sharedStartFailureWorker = createFileScopedHubWorker({}, () =>
  startMockUserHubWorker({
    id: `agent-start-failure-${randomUUID()}`,
    email: "agent-start-failure@example.com",
    name: "Agent Start Failure",
  }));

async function withStartFailureScenario(agentName, run) {
  const worker = await sharedStartFailureWorker.get();
  const sockets = [];
  const trackSocket = (socket) => {
    sockets.push(socket);
    return socket;
  };
  let daemon;
  try {
    const scenario = await createPgSpawnableScenario(worker, { agentName });
    ({ daemon } = scenario);
    return await run({ worker, scenario, trackSocket });
  } finally {
    for (const socket of sockets) socket?.ws?.close();
    daemon?.ws?.close();
  }
}

/** The spawn command has gone out three times with every lease left to lapse; the Hub finds it
 * when it next hands the machine work, here a second start. */
async function leaveUnanswered(worker, scenario, command) {
  const { daemon, channelId, registration } = scenario;
  await inTestTransaction(tx => tx.query({ text: `UPDATE data.machine_daemon_commands
    SET attempts=3,lease_until=clock_timestamp()-interval '1 second' WHERE command_id=$1 RETURNING command_id`,
  values: [command.requestId] }));
  const next = daemon.inbox.waitFor(message => message.channelId === channelId && isSpawnOf(message, registration) &&
    message.runId !== command.runId, "the next start");
  await postAutoLaunch(worker, { ...scenario, harness: registration.harness }, "start again");
  await next;
}

// Notice placement/deduplication, pre-spawn repository failure codes & redaction,
// auto-wake termination (`wake_failed`), and silent-machine verdict rules are
// formally proved in Z3 (`packages/core-mbt/mbt/startup_failure_policy.mbt`) and
// verified in `startup-failure-formal-contract.test.mjs` and
// `machine-run-failure-notice.test.mjs`. These three orthogonal E2E tests prove
// the live Workerd + Daemon + PostgreSQL wiring.
describe("agent start failure notice", { concurrency: 3 }, () => {
  test("a Workstation startup failure is recorded once on its summon and purges the live Instance", () =>
    withStartFailureScenario("codex-start-failure", async ({ worker, scenario, trackSocket }) => {
      const { auth, channelId, daemon } = scenario;
      const { command, token: runToken } = await launchScenarioRun(worker, scenario, "reproduce startup failure");
      sendSpawnResult(daemon, command, { ok: true, pid: 4242 });
      const agent = trackSocket(await connectAgent(worker, runAgentConnection(command, channelId), runToken));
      const instanceId = agent.agent.instanceId || agent.agent.id;
      const liveBeforeFailure = await json(await worker.fetch("/api/agent-instances", { headers: auth }));
      assert.ok(liveBeforeFailure.instances.some((instance) => instance.instanceId === instanceId));

      const runtimeError =
        "Codex error: This request was blocked by our safety systems. Reason: Potentially unintended activity.";
      const shutdown = agent.inbox.waitFor((message) => message.type === "shutdown_requested", "Runtime startup failure purge");
      const exitReport = {
        type: "machine_run_exited",
        requestId: `failure-exit:${command.runId}`,
        runId: command.runId,
        executionKey: command.executionKey,
        agentId: command.identityId,
        agentName: command.agentName,
        pid: 4242,
        status: "exit code: 1",
        exitCode: 1,
        statusPhase: "wrapper_startup_failed",
        runStatusDetail: runtimeError,
        completed: true,
        delivered: false,
      };
      daemon.ws.send(JSON.stringify(exitReport));
      await shutdown;
      await daemon.inbox.waitFor(message => message.type === "machine_run_report_acked" &&
        message.requestId === exitReport.requestId, "first failure report committed");
      daemon.ws.send(JSON.stringify(exitReport));
      await daemon.inbox.waitFor(message => message.type === "machine_run_report_acked" &&
        message.requestId === exitReport.requestId, "replayed failure report committed");

      const { notes } = await runNote(worker, auth, channelId, command.runId, "startup failure on its summon");
      assert.equal(notes.length, 1, "replayed terminal reports must not duplicate the note");
      assert.match(notes[0].text, /Couldn't start @codex-start-failure/u);
      assert.match(notes[0].text, /wrapper_startup_failed/u);
      assert.ok(notes[0].text.includes(runtimeError));
      const history = await json(await worker.fetch(`/api/channels/${channelId}/history?limit=20`, { headers: auth }));
      assert.equal(history.messages.filter(message => message.metadata?.source === "machine_run_failure").length, 0,
        "the failure is not posted as another message");
      const liveAfterFailure = await json(await worker.fetch("/api/agent-instances", { headers: auth }));
      assert.equal(liveAfterFailure.instances.some((instance) => instance.instanceId === instanceId), false,
        "wrapper startup failure must not leave a ghost online Instance");
    }));

  test("a start its connected machine never answers is ended after three deliveries and said on its summon", () =>
    withStartFailureScenario("codex-silent", async ({ worker, scenario }) => {
      const { auth, channelId, daemon, registration } = scenario;
      const first = daemon.inbox.waitFor(message => message.channelId === channelId && isSpawnOf(message, registration),
        "the start, handed out once");
      await postAutoLaunch(worker, { ...scenario, harness: registration.harness }, "start on a machine that says nothing");
      const command = await first;
      await leaveUnanswered(worker, scenario, command);

      const { notes } = await runNote(worker, auth, channelId, command.runId, "the silent start on its summon");
      assert.equal(notes.length, 1);
      assert.match(notes[0].text, /Couldn't start @codex-silent/u);
      assert.ok(notes[0].text.includes(
        "machine_not_answering: the machine is connected but did not answer the start command, sent to it 3 times. Nothing was started."),
      notes[0].text);
      const launch = await diagnosedLaunch(worker, { ...auth, "content-type": "application/json" }, command.runId);
      assert.equal(launch.state, "failed");
      assert.equal(launch.errorCode, "machine_not_answering");
      const [stored] = await inTestTransaction(tx => tx.query({
        text: "SELECT status,result_json->>'unanswered' AS unanswered FROM data.machine_daemon_commands WHERE command_id=$1",
        values: [command.requestId] }));
      assert.deepEqual(stored, { status: "failed", unanswered: "true" });
    }));

  test("an Agent that connected is not failed because its daemon never reported the start", () =>
    withStartFailureScenario("codex-quiet", async ({ worker, scenario, trackSocket }) => {
      const { auth, channelId } = scenario;
      const { command, token } = await launchScenarioRun(worker, scenario, "start on a daemon that reports nothing");
      const agent = trackSocket(await connectAgent(worker, runAgentConnection(command, channelId), token));
      const instanceId = agent.agent.instanceId || agent.agent.id;
      await leaveUnanswered(worker, scenario, command);
      const report = () => inTestTransaction(tx => tx.query({
        text: "SELECT state FROM data.machine_run_terminal_reports WHERE run_id=$1 AND event_type='machine_spawn_result'",
        values: [command.runId] }));
      let finalized;
      for (let attempt = 0; attempt < 200 && !(finalized = (await report())[0]?.state === "finalized"); attempt += 1) await sleep(20);
      assert.equal(finalized, true, "the recorded report is finalized");

      const headers = { ...auth, "content-type": "application/json" };
      const launch = await diagnosedLaunch(worker, headers, command.runId);
      assert.equal(launch.state, "connected");
      assert.equal(launch.errorCode, undefined);
      const live = await json(await worker.fetch("/api/agent-instances", { headers: auth }));
      assert.ok(live.instances.some(instance => instance.instanceId === instanceId), "the Agent keeps its Run");
      const history = await json(await worker.fetch(`/api/channels/${channelId}/history?limit=20`, { headers: auth }));
      assert.deepEqual(history.messages.flatMap(message => message.commandResult?.notes ?? [])
        .filter(note => note.runId === command.runId), [], "nothing is said about a start that happened");
    }));
});
