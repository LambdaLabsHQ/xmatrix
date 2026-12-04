import { describe } from "node:test";
import {
  connectTestRuntime,
  createFileScopedHubWorker,
  prepareTestAgentRun,
} from "./e2e-utils.mjs";
import {
  assert,
  json,
  makeInbox,
  randomUUID,
  sleep,
  test,
  waitForChannelHistoryMessage,
} from "./agent-mention-spawn.fixture.mjs";
import {
  acceptSpaceInvite, createSpace, inviteToSpace, daemonIdentity, startPgHubWorker,
} from "./agent-launch-postgres.fixture.mjs";

const KILL_ALL_UNIQUE = randomUUID();
const KILL_ALL_OWNER_TOKEN = `kill-all-owner-${KILL_ALL_UNIQUE}`;
const KILL_ALL_MEMBER_TOKEN = `kill-all-member-${KILL_ALL_UNIQUE}`;
const KILL_ALL_OWNER_USER_ID = `kill-all-owner-user-${KILL_ALL_UNIQUE}`;
const KILL_ALL_MEMBER_USER_ID = `kill-all-member-user-${KILL_ALL_UNIQUE}`;
const LEAVE_UNIQUE = randomUUID();
const LEAVE_OWNER_TOKEN = `leave-owner-${LEAVE_UNIQUE}`;
const LEAVE_OWNER_USER_ID = `leave-owner-user-${LEAVE_UNIQUE}`;

const sharedInterventionWorker = createFileScopedHubWorker({}, () =>
  startPgHubWorker({
    vars: {
      XMATRIX_MOCK_AUTH_USERS: JSON.stringify({
        [KILL_ALL_OWNER_TOKEN]: {
          id: KILL_ALL_OWNER_USER_ID,
          email: `${KILL_ALL_OWNER_USER_ID}@example.com`,
          name: "Kill All Owner",
        },
        [KILL_ALL_MEMBER_TOKEN]: {
          id: KILL_ALL_MEMBER_USER_ID,
          email: `${KILL_ALL_MEMBER_USER_ID}@example.com`,
          name: "Kill All Member",
        },
        [LEAVE_OWNER_TOKEN]: {
          id: LEAVE_OWNER_USER_ID,
          email: `${LEAVE_OWNER_USER_ID}@example.com`,
          name: "Leave Owner",
        },
      }),
    },
  }));

describe("product agent intervention", { concurrency: 2 }, () => {
test("a non-owner channel member's /kill all stops every live instance in that channel", async () => {
  const unique = KILL_ALL_UNIQUE;
  const ownerToken = KILL_ALL_OWNER_TOKEN;
  const memberToken = KILL_ALL_MEMBER_TOKEN;
  const worker = await sharedInterventionWorker.get();
  let ownerDaemon;
  let memberDaemon;
  let ownerAgent;
  let memberAgent;
  try {
    const ownerAuth = {
      Authorization: `Bearer ${ownerToken}`,
      "content-type": "application/json",
    };
    const space = await createSpace(worker, `Kill all ${unique}`, ownerToken);
    await acceptSpaceInvite(worker, await inviteToSpace(worker, space.id, ownerToken), memberToken);
    const channel = (await json(await worker.fetch("/api/channels", {
      method: "POST",
      headers: ownerAuth,
      body: JSON.stringify({
        spaceId: space.id,
        mode: "open",
        name: `kill-all-${unique}`,
      }),
    }))).channel;
    const ownerMachineId = `machine:kill-all-owner-${unique}`;
    const ownerHostId = `kill-all-owner-host-${unique}`;
    const memberMachineId = `machine:kill-all-member-${unique}`;
    const memberHostId = `kill-all-member-host-${unique}`;
    ownerDaemon = await connectTestRuntime(worker, daemonIdentity({ machineId: ownerMachineId, hostId: ownerHostId }), ownerToken, makeInbox);
    memberDaemon = await connectTestRuntime(worker, daemonIdentity({ machineId: memberMachineId, hostId: memberHostId }), memberToken, makeInbox);

    const ownerRun = await prepareTestAgentRun(worker, {
      spaceId: space.id,
      targetChannelId: channel.id,
      name: `owner-agent-${unique}`,
      agentType: "codex",
      metadata: {
        tool: "codex",
        machineId: ownerMachineId,
        hostId: ownerHostId,
        hostName: ownerHostId,
      },
    }, ownerToken);
    ownerAgent = await connectTestRuntime(
      worker,
      ownerRun.body,
      ownerRun.token,
      makeInbox,
    );
    const memberRun = await prepareTestAgentRun(worker, {
      spaceId: space.id,
      targetChannelId: channel.id,
      name: `member-agent-${unique}`,
      spaceAdminToken: ownerToken,
      agentType: "codex",
      metadata: {
        tool: "codex",
        machineId: memberMachineId,
        hostId: memberHostId,
        hostName: memberHostId,
      },
    }, memberToken);
    memberAgent = await connectTestRuntime(
      worker,
      memberRun.body,
      memberRun.token,
      makeInbox,
    );

    const ownerStopPromise = ownerDaemon.inbox.waitFor(
      (message) => message.type === "machine_stop_agent",
      "owner machine stop",
    );
    const memberStopPromise = memberDaemon.inbox.waitFor(
      (message) => message.type === "machine_stop_agent",
      "member machine stop",
    );
    const memberHeaders = { Authorization: `Bearer ${memberToken}`, "content-type": "application/json" };
    // Empty collaborator declaration declaratively stops every live instance in the channel.
    const reconcileRequestId = crypto.randomUUID();
    const reconcilePromise = worker.fetch(`/api/channels/${encodeURIComponent(channel.id)}/collaborators/reconcile`, {
      method: "POST",
      headers: memberHeaders,
      body: JSON.stringify({ declaration: "", requestId: reconcileRequestId }),
    });
    const stops = await Promise.all([ownerStopPromise, memberStopPromise]);
    const stopSourceIds = [
      `collaborators-reconcile:${reconcileRequestId}:stop:1`,
      `collaborators-reconcile:${reconcileRequestId}:stop:2`,
    ];
    const stopReceipts = async () => {
      const page = await json(await worker.fetch(
        `/api/channels/${encodeURIComponent(channel.id)}/agent-launches/query`,
        { method: "POST", headers: memberHeaders, body: JSON.stringify({ sourceMessageIds: stopSourceIds }) },
      ));
      return page.stops ?? [];
    };
    const reconcileResp = await reconcilePromise;
    assert.equal(reconcileResp.status, 200, await reconcileResp.clone().text());
    const accepted = await stopReceipts();
    assert.equal(accepted.length, 2, JSON.stringify(accepted));
    assert.ok(accepted.every((stop) => stop.phase === "accepted"));
    for (const [daemon, stop] of [[ownerDaemon, stops[0]], [memberDaemon, stops[1]]]) {
      const response = await worker.fetch("/api/daemon/control-result", {
        method: "POST",
        headers: { Authorization: `Bearer ${daemon.machineCredential}`, "content-type": "application/json" },
        body: JSON.stringify({
        type: "machine_stop_result",
        requestId: stop.requestId,
        runId: stop.runId,
        executionKey: stop.executionKey,
        agentId: stop.agentId,
        instanceId: stop.instanceId,
        ...Object.fromEntries(["resumeSessionKey", "daemonRequestId", "repoIdentity", "repoKeyId", "slotId",
          "worktreeDisposition"].filter((key) => stop[key] !== undefined).map((key) => [key, stop[key]])),
        ok: true,
        pid: 4242,
        relayLease: stop.relayLease,
        }),
      });
      assert.equal(response.status, 200, await response.text());
    }
    const deadline = Date.now() + 15_000;
    let confirmed = [];
    while (Date.now() < deadline) {
      confirmed = await stopReceipts();
      if (confirmed.length === 2 && confirmed.every((stop) => stop.phase === "confirmed")) break;
      await sleep(25);
    }
    assert.deepEqual(confirmed.map((stop) => stop.phase).sort(), ["confirmed", "confirmed"], JSON.stringify(confirmed));
    const history = await json(await worker.fetch(
      `/api/channels/${encodeURIComponent(channel.id)}/history?limit=50`,
      { headers: { Authorization: `Bearer ${memberToken}` } },
    ));
    const bodies = (history.messages || []).map((message) => message.body).filter((body) => typeof body === "string");
    assert.equal(bodies.some((body) => body.startsWith("Stop requested for")), false);
    assert.equal(bodies.some((body) => body.includes("process tree is terminated")), false);

  } finally {
    ownerAgent?.ws.close();
    memberAgent?.ws.close();
    ownerDaemon?.ws.close();
    memberDaemon?.ws.close();
  }
});

test("an Agent run leaving its own channel stops that run", async () => {
  const unique = LEAVE_UNIQUE;
  const ownerToken = LEAVE_OWNER_TOKEN;
  const worker = await sharedInterventionWorker.get();
  let daemon;
  let agent;
  try {
    const ownerAuth = { Authorization: `Bearer ${ownerToken}`, "content-type": "application/json" };
    const space = (await json(await worker.fetch("/api/spaces", {
      method: "POST", headers: ownerAuth, body: JSON.stringify({ name: `Leave ${unique}` }),
    }))).space;
    const createChannel = async (name) => (await json(await worker.fetch("/api/channels", {
      method: "POST", headers: ownerAuth, body: JSON.stringify({ spaceId: space.id, mode: "open", name }),
    }))).channel;
    const channel = await createChannel(`leave-${unique}`);
    const elsewhere = await createChannel(`leave-elsewhere-${unique}`);
    const machineId = `machine:leave-${unique}`;
    const hostId = `leave-host-${unique}`;
    daemon = await connectTestRuntime(worker, daemonIdentity({ machineId: machineId, hostId: hostId }), ownerToken, makeInbox);
    const run = await prepareTestAgentRun(worker, {
      spaceId: space.id,
      targetChannelId: channel.id,
      name: `leave-agent-${unique}`,
      agentType: "codex",
      metadata: { tool: "codex", machineId, hostId, hostName: hostId },
    }, ownerToken);
    agent = await connectTestRuntime(worker, run.body, run.token, makeInbox);
    const agentAuth = { Authorization: `Bearer ${run.token}`, "content-type": "application/json" };

    // A run lives in one Channel; it cannot leave, or stop itself from, another.
    const refused = await worker.fetch(`/api/channels/${encodeURIComponent(elsewhere.id)}/leave`, {
      method: "POST", headers: agentAuth,
    });
    assert.equal(refused.status, 403, await refused.clone().text());
    assert.equal((await refused.json()).code, "agent_run_channel_mismatch");

    const stopPromise = daemon.inbox.waitFor(
      (message) => message.type === "machine_stop_agent",
      "leave machine stop",
    );
    const left = await worker.fetch(`/api/channels/${encodeURIComponent(channel.id)}/leave`, {
      method: "POST", headers: agentAuth,
    });
    assert.equal(left.status, 200, await left.clone().text());
    assert.equal((await left.json()).stopping, true);
    const stop = await stopPromise;
    assert.equal(stop.channelId, channel.id);
    const notice = await waitForChannelHistoryMessage(
      worker,
      ownerToken,
      channel.id,
      (message) => (message.body || "").endsWith(" left the channel."),
      "leave notice",
    );
    assert.match(notice.body, /^@leave-agent-/u);
  } finally {
    agent?.ws.close();
    daemon?.ws.close();
  }
});
});
