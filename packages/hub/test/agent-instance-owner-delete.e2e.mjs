import { after, describe } from "node:test";
import { xmatrixRepositoryInstallation, startGitHubUserWorker } from "./support/github-user-worker.mjs";
import {
  assert,
  connectAgent,
  json,
  mintAgentRunToken,
  MOCK_TOKEN,
  randomUUID,
  sleep,
  test,
  waitForChannelHistoryMessage,
} from "./agent-mention-spawn.fixture.mjs";
import {
  channelSpaceId, connectDaemon, createClosedChannel, createWorkspace, isSpawnOf, postAutoLaunch, registerTestAgent,
  sendSpawnResult, sendStopResult, testMachine,
} from "./agent-launch-postgres.fixture.mjs";
import { createFileScopedHubWorker } from "./e2e-utils.mjs";
import {
  grantRegistrationRepository,
} from "./registration-launch.fixture.mjs";

const SHARED_INSTALLATION_ID = "starting-delete-installation";
let sharedGitHubServer = null;
const sharedOwnerDeleteWorker = createFileScopedHubWorker({}, async () => {
  sharedGitHubServer = await xmatrixRepositoryInstallation(SHARED_INSTALLATION_ID);
  return startGitHubUserWorker(
    {
      id: `daemon-owner-delete-${randomUUID()}`,
      email: "daemon-owner-delete@example.com",
      name: "Daemon Owner Delete E2E",
    },
    sharedGitHubServer.url,
  );
});

after(async () => {
  const server = sharedGitHubServer;
  sharedGitHubServer = null;
  if (server) await server.close();
});

async function withSharedOwnerDeleteDaemon(machineSlug, channelPrefix, body) {
  const worker = await sharedOwnerDeleteWorker.get();
  const auth = { Authorization: `Bearer ${MOCK_TOKEN}` };
  const { hostId, machineId } = testMachine(machineSlug);
  const channelId = (await createClosedChannel(worker, `${channelPrefix}-${randomUUID()}`)).id;
  const daemon = await connectDaemon(worker, { machineId, hostId });
  try {
    return await body({ worker, auth, hostId, machineId, channelId, daemon });
  } finally {
    daemon.ws.close();
  }
}

describe("agent instance owner delete", { concurrency: 3 }, () => {
test("owner delete makes an Agent Instance permanently unavailable to reborn", async () => {
  await withSharedOwnerDeleteDaemon("workstation-fence", "reborn-fence", async ({ worker, auth, hostId, machineId, channelId, daemon }) => {
    let foreignDaemon;
    let firstAgent;
    try {
      const canonicalCwd = `/tmp/xmatrix-reborn-fence-${randomUUID()}`;
    await createWorkspace(worker, { machineId, hostId, canonicalCwd, displayName: "reborn-fence-workspace" });

    const registration = await registerTestAgent(worker, { token: MOCK_TOKEN,
      spaceId: await channelSpaceId(channelId), machineId, displayName: "codex-reborn-fence", canonicalCwd });
    await postAutoLaunch(worker, { channelId, machineId, canonicalCwd }, "seed before stop fence");
    const first = await daemon.inbox.waitFor(
      (message) => message.type === "machine_spawn_agent" && message.channelId === channelId &&
        isSpawnOf(message, registration),
      "initial machine spawn before stop fence",
    );
    sendSpawnResult(daemon, first, { instanceId: undefined, ok: true, pid: 4242 });

    foreignDaemon = await connectDaemon(worker, testMachine("foreign-fence"));
    foreignDaemon.ws.send(JSON.stringify({
      type: "machine_run_exited",
      runId: first.runId,
      executionKey: first.executionKey,
      agentId: first.identityId,
      agentName: first.agentName,
      pid: 4242,
      status: "simulated foreign daemon exit",
      exitCode: 0,
    }));
    await foreignDaemon.inbox.waitFor(
      (message) => message.type === "error",
      "foreign daemon exit rejection",
    );

    const firstToken = await mintAgentRunToken(worker, daemon, first, channelId);
    firstAgent = await connectAgent(worker, {
      identityId: first.identityId,
      name: first.agentName,
      agentType: "codex",
      clientVersion: "0.16.698",
      capabilities: ["chat", "tools"],
      metadata: {
        tool: "codex",
        machineId,
        hostId,
        workspaceMachineId: first.workspace.machineId,
        workspaceCwd: first.workspace.canonicalCwd,
        workspaceName: first.workspace.displayName,
        cwd: first.workspace.canonicalCwd,
        runId: first.runId,
        executionKey: first.executionKey,
        autoJoinChannelId: channelId,
      },
    }, firstToken);
    const liveInstanceId = firstAgent.agent?.instanceId || firstAgent.agent?.id;
    assert.equal(typeof liveInstanceId, "string");
    assert.ok(liveInstanceId.length > 0, "first connect must expose instanceId");

    // Instance pause/resume is retired: an Instance is live or it is not. A
    // stale client body must fail closed rather than silently do nothing.
    const instanceRoute =
      `/api/spaces/${encodeURIComponent(registration.spaceId)}/channels/${encodeURIComponent(channelId)}/agent-instances/${encodeURIComponent(liveInstanceId)}`;
    for (const retired of [{ paused: true }, { action: "resume" }]) {
      const response = await worker.fetch(instanceRoute, {
        method: "PATCH",
        headers: { ...auth, "content-type": "application/json" },
        body: JSON.stringify(retired),
      });
      assert.equal(response.status, 400, await response.clone().text());
    }

    // Product delete is a strict two-phase operation: typed abandon must
    // complete before Authority terminal/offline and Runtime trace purge.
    const abandonCommandPromise = daemon.inbox.waitFor(
      (message) => message.type === "machine_stop_agent" &&
        message.runId === first.runId,
      "owner delete rolling-compatible stop",
    );
    let deleteSettled = false;
    const stoppedPromise = worker.fetch(instanceRoute, { method: "DELETE", headers: auth }).finally(() => { deleteSettled = true; });
    const abandonCommand = await abandonCommandPromise;
    assert.equal(abandonCommand.instanceId, liveInstanceId);
    assert.equal(abandonCommand.agentId, liveInstanceId, "a Run's actor is its Instance");
    assert.equal(abandonCommand.worktreeDisposition, undefined);
    assert.equal(abandonCommand.resumeSessionKey, undefined);
    await sleep(50);
    assert.equal(deleteSettled, false, "DELETE must not terminalize before abandon completes");
    sendStopResult(daemon, abandonCommand, { instanceId: `${abandonCommand.instanceId}:mismatch`, ok: true, pid: 4242 });
    await sleep(50);
    assert.equal(deleteSettled, false, "mismatched abandon result must not terminalize DELETE");
    sendStopResult(daemon, abandonCommand, { ok: true, pid: 4242 });
    const stopped = await stoppedPromise;
    assert.equal(stopped.status, 200, await stopped.text());
    firstAgent.ws.close();
    firstAgent = undefined;

    let sawDeletedSpawn = false;
    void daemon.inbox.waitFor(
      (message) => message.type === "machine_spawn_agent" &&
        message.channelId === channelId && message.resume === true,
      "unexpected reborn spawn after owner delete",
      500,
    ).then(() => { sawDeletedSpawn = true; }).catch(() => {});
    const deletedReborn = await worker.fetch(`/api/channels/${encodeURIComponent(channelId)}/messages`, {
      method: "POST",
      headers: { ...auth, "content-type": "application/json" },
      body: JSON.stringify({ body: "@codex-reborn-fence:1:reborn after owner delete" }),
    });
    assert.equal(deletedReborn.status, 200);
    await sleep(500);
    assert.equal(sawDeletedSpawn, false, "deleted Agent Instance must remain unrecoverable by reborn");
    } finally {
      if (firstAgent) firstAgent.ws.close();
      if (foreignDaemon) foreignDaemon.ws.close();
    }
  });
});

test("owner delete fences an in-flight remote-repo spawn before abandoning its pooled slot", async () => {
  await withSharedOwnerDeleteDaemon("starting-delete", "starting-delete", async ({ worker, auth, machineId, channelId, daemon }) => {
    const installationId = SHARED_INSTALLATION_ID;

    const registration = await registerTestAgent(worker, { token: MOCK_TOKEN,
      spaceId: await channelSpaceId(channelId), machineId, displayName: "codex-starting-delete" });
    await grantRegistrationRepository(worker, { token: MOCK_TOKEN, key: registration,
      repository: "LambdaLabsHQ/xmatrix", installationId });
    const started = await worker.fetch(`/api/channels/${encodeURIComponent(channelId)}/messages`, {
      method: "POST",
      headers: { ...auth, "content-type": "application/json" },
      body: JSON.stringify({ launch: true, body: `@auto harness:codex machine:${machineId} repo:LambdaLabsHQ/xmatrix delete during spawn` }),
    });
    assert.equal(started.status, 200, await started.text());
    const spawn = await daemon.inbox.waitFor(
      (message) => message.type === "machine_spawn_agent" &&
        message.channelId === channelId && isSpawnOf(message, registration),
      "remote-repo spawn before concurrent delete",
      30_000,
    );
    assert.equal(typeof spawn.instanceId, "string");
    // Admitted: from here the daemon may be starting the process.
    await mintAgentRunToken(worker, daemon, spawn, channelId);

    const abandonCommandPromise = daemon.inbox.waitFor(
      (message) => message.type === "machine_stop_agent" && message.runId === spawn.runId,
      "typed abandon after in-flight spawn completes",
    );
    let deleteSettled = false;
    const deletePromise = worker.fetch(
      `/api/spaces/${encodeURIComponent(registration.spaceId)}/channels/${encodeURIComponent(channelId)}/agent-instances/${encodeURIComponent(spawn.instanceId)}`,
      { method: "DELETE", headers: auth },
    ).finally(() => { deleteSettled = true; });
    // Awaited below; an earlier failure must not surface as its rejection.
    deletePromise.catch(() => {});
    await sleep(100);
    assert.equal(deleteSettled, false, "DELETE must wait for the exact in-flight spawn intent");

    const repoPool = {
      repoIdentity: "github.com/lambdalabshq/xmatrix",
      repoKeyId: "a".repeat(64),
      slotId: "c".repeat(32),
    };
    sendSpawnResult(daemon, spawn, { ok: true, pid: 4343, metadata: { repoPool } });

    const abandon = await abandonCommandPromise;
    assert.equal(abandon.instanceId, spawn.instanceId);
    assert.equal(abandon.agentId, spawn.instanceId, "a Run's actor is its Instance");
    assert.equal(abandon.worktreeDisposition, "abandon");
    assert.equal(abandon.resumeSessionKey, spawn.resumeSessionKey);
    assert.deepEqual(
      {
        repoIdentity: abandon.repoIdentity,
        repoKeyId: abandon.repoKeyId,
        slotId: abandon.slotId,
      },
      repoPool,
    );
    sendStopResult(daemon, abandon, { repoIdentity: abandon.repoIdentity, repoKeyId: abandon.repoKeyId,
      slotId: abandon.slotId, ok: true, pid: 4343 });
    const deleted = await deletePromise;
    assert.equal(deleted.status, 200, await deleted.text());

    const failedChannelId = (await createClosedChannel(worker, `failed-start-delete-${randomUUID()}`)).id;
    const failedStarted = await worker.fetch(`/api/channels/${encodeURIComponent(failedChannelId)}/messages`, {
      method: "POST",
      headers: { ...auth, "content-type": "application/json" },
      body: JSON.stringify({ launch: true, body: `@auto harness:codex machine:${machineId} repo:LambdaLabsHQ/xmatrix delete after failed acknowledgement` }),
    });
    assert.equal(failedStarted.status, 200, await failedStarted.text());
    const failedSpawn = await daemon.inbox.waitFor(
      (message) => message.type === "machine_spawn_agent" &&
        message.channelId === failedChannelId && isSpawnOf(message, registration),
      "remote-repo spawn whose acknowledgement fails after admission",
      30_000,
    );
    await mintAgentRunToken(worker, daemon, failedSpawn, failedChannelId);
    const failedRepoPool = {
      repoIdentity: "github.com/lambdalabshq/xmatrix",
      repoKeyId: "d".repeat(64),
      slotId: "f".repeat(32),
    };
    const failedAbandonPromise = daemon.inbox.waitFor(
      (message) => message.type === "machine_stop_agent" && message.runId === failedSpawn.runId,
      "typed abandon after failed spawn acknowledgement retained pool authority",
    );
    const failedDeletePromise = worker.fetch(
      `/api/spaces/${encodeURIComponent(registration.spaceId)}/channels/${encodeURIComponent(channelId)}/agent-instances/${encodeURIComponent(failedSpawn.instanceId)}`,
      { method: "DELETE", headers: auth },
    );
    sendSpawnResult(daemon, failedSpawn, { ok: false, error: "registry persistence and child rollback were not proven", metadata: { repoPool: failedRepoPool } });
    const failedAbandon = await failedAbandonPromise;
    assert.equal(failedAbandon.worktreeDisposition, "abandon");
    assert.equal(failedAbandon.resumeSessionKey, failedSpawn.resumeSessionKey);
    assert.deepEqual(
      {
        repoIdentity: failedAbandon.repoIdentity,
        repoKeyId: failedAbandon.repoKeyId,
        slotId: failedAbandon.slotId,
      },
      failedRepoPool,
    );
    sendStopResult(daemon, failedAbandon, { repoIdentity: failedAbandon.repoIdentity,
      repoKeyId: failedAbandon.repoKeyId, slotId: failedAbandon.slotId, ok: true });
    const failedDeleted = await failedDeletePromise;
    assert.equal(failedDeleted.status, 200, await failedDeleted.text());
  });
});

test("a failed daemon stop result answers on its command that the process may still run", async () => {
  await withSharedOwnerDeleteDaemon("workstation-stop-failed", "stop-failed", async ({ worker, auth, hostId, machineId, channelId, daemon }) => {
    const canonicalCwd = `/tmp/xmatrix-stop-failed-${randomUUID()}`;
    await createWorkspace(worker, { machineId, hostId, canonicalCwd, displayName: "stop-failed-workspace" });

    await registerTestAgent(worker, { token: MOCK_TOKEN,
      spaceId: await channelSpaceId(channelId), machineId, displayName: "codex-stop-failed", canonicalCwd });
    const launchPosted = await postAutoLaunch(worker, { channelId, machineId, canonicalCwd }, "run before failed stop");
    const stopMessageId = launchPosted.message.messageId;
    const spawned = await daemon.inbox.waitFor(
      (message) => message.type === "machine_spawn_agent" && message.channelId === channelId,
      "spawn before failed stop",
    );

    const stopCommandPromise = daemon.inbox.waitFor(
      (message) => message.type === "machine_stop_agent" && message.runId === spawned.runId,
      "failed-stop machine stop command",
    );
    const posted = await worker.fetch(`/api/channels/${encodeURIComponent(channelId)}/collaborators/reconcile`, {
      method: "POST",
      headers: { ...auth, "content-type": "application/json" },
      body: JSON.stringify({
        action: { kind: "stop", target: "codex-stop-failed:1", instanceId: spawned.instanceId },
        requestId: randomUUID(),
      }),
    });
    assert.equal(posted.status, 200, await posted.clone().text());
    const stopCommand = await stopCommandPromise;

    const hostError =
      "process tree still alive after termination: [9999] " +
      "(wrapper /Users/dev/.local/bin/xmatrix claude --resume s-123)";
    sendStopResult(daemon, stopCommand, { ok: false, pid: 9999, error: hostError });
    // A channel stop's result answers on the stop command, not as another message.
    const stopFailed = (message) => (message.commandResult?.notes ?? []).filter((note) =>
      note.runId === spawned.runId && note.text.startsWith("Couldn't stop @codex-stop-failed on "));
    const answered = await waitForChannelHistoryMessage(
      worker,
      MOCK_TOKEN,
      channelId,
      (message) => message.messageId === stopMessageId && stopFailed(message).length > 0,
      "failed stop on its command",
    );
    const [failure] = stopFailed(answered);
    assert.ok(failure.text.includes("may still be running"),
      "the result must warn that the process may still be running");
    // It shows the daemon's own error after boundary redaction: local paths
    // and credentials never enter channel-visible fields.
    assert.ok(failure.text.includes("process tree still alive after termination: [9999]"),
      "the result shows the originating daemon error");
    assert.ok(!JSON.stringify(answered).includes("/Users/dev/"), "no channel-visible field carries a local path");

    // A duplicate late result must not duplicate it.
    sendStopResult(daemon, stopCommand, { ok: false, pid: 9999, error: hostError });
    await sleep(200);
    const history = await json(await worker.fetch(
      `/api/channels/${encodeURIComponent(channelId)}/history?limit=50`,
      { headers: auth },
    ));
    const stopMessage = (history.messages || []).find((message) => message.messageId === stopMessageId);
    assert.equal(stopFailed(stopMessage).length, 1, "late duplicate stop results must not duplicate the result");
    assert.equal((history.messages || []).filter((message) => typeof message.body === "string" &&
      message.body.startsWith("Couldn't stop @codex-stop-failed on ")).length, 0, "no notice message is posted");
  });
});
});
