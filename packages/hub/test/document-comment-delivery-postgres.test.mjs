import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { integration } from "../../db/test/postgres-database.fixture.mjs";
import { acknowledgeAgentInboxWake, agentInboxFrame, listPendingAgentInboxWakes } from "../src/agent-inbox.ts";
import { inboxDelivery, legacyInboxAck } from "../src/runtime-transport/inbox-delivery.ts";
import { commentClient } from "./support/document-comments-client.fixture.mjs";
import { appendOwnerBlock, openDocumentChannelFixture } from "./support/document-transactions-postgres.fixture.mjs";
import { cellWithAgents } from "./support/live-agent-cell.mjs";
import { recordingRuntimeNamespace } from "./support/runtime-namespace.mjs";

integration("a saved discussion wakes live sockets once, persists durable agent_inbox wakes, and replays on reconnect", async () => {
  const spaceId = "sp-1", channelId = "ch-1", ownerId = "owner-1";
  const ctx = await openDocumentChannelFixture("comment_delivery", { spaceId, channelId, ownerId });
  const { f, env, ownerAuth } = ctx;
  try {
    const quote = "@antigravity:1";
    await appendOwnerBlock(ctx, channelId, "anchor", quote);
    const agents = ["1", "3"].map(n => ({
      agentName: "antigravity", agentId: "agent:owner:ag", instanceId: "ch-1:" + n, channelInstanceId: n, status: "busy",
    }));
    await f.run("INSERT INTO data.agent_registrations VALUES ($1,'machine','antigravity',1,now(),now())", [ownerId]);
    await f.run("INSERT INTO data.space_agent_registrations VALUES ($1,$2,'machine','antigravity','antigravity','{}',1,now(),now())",
      [spaceId, ownerId]);
    for (const agent of agents) {
      const runId = agent.instanceId + "#1";
      await f.run(`INSERT INTO data.runs(run_id,owner_user_id,channel_id,status,version,metadata_json,created_at,updated_at)
        VALUES($1,$2,$3,'running',1,'{}',now(),now())`, [runId, ownerId, channelId]);
      await f.run(`INSERT INTO data.instances(instance_id,run_id,channel_id,channel_instance_id,status,version,created_at,updated_at)
        VALUES($1,$2,$3,$4,'busy',1,now(),now())`, [agent.instanceId, runId, channelId, Number(agent.channelInstanceId)]);
      await f.run(`INSERT INTO data.run_agent_registrations(run_id,space_id,owner_user_id,machine_id,harness,actor_user_id,
        allocation_id,authorization_digest,grant_revision,grant_execution_revision,policy_revision,policy_execution_revision,requested_json)
        VALUES ($1,$2,$3,'machine','antigravity',$3,$4,repeat('d',64),1,1,1,1,'{}')`, [runId, spaceId, ownerId, randomUUID()]);
    }
    const { cell, sockets } = cellWithAgents(ownerId, agents);
    env.RELAY_RUNTIME = recordingRuntimeNamespace([], (_, request) => cell.fetch(request));
    const post = await commentClient(env, channelId, ownerAuth);
    const work = id => sockets.get(id).sent.filter(frame => frame.type === "channel_message_received");
    const root = await post("", { startBlockId: "anchor", endBlockId: "anchor", startCharOffset: 0,
      endCharOffset: quote.length, quote, body: "Why?" }, 201, true);
    assert.equal(root.deliveryFailed, undefined);
    for (const { instanceId } of agents) {
      assert.equal(work(instanceId).length, 1);
      assert.equal(work(instanceId)[0].steerAllowed, true, "the quote cannot interrupt the addressed peer");
      assert.match(work(instanceId)[0].prompt, /Why\?/);
      assert.equal(legacyInboxAck(work(instanceId)[0].message), true);
    }
    const id = root.comment.id;
    const reply = await post(id, { action: "reply", body: "@antigravity:3" }, 200, true);
    assert.equal(reply.deliveryFailed, undefined);
    assert.equal(work("ch-1:1").length, 1);
    assert.equal(work("ch-1:3").length, 2);
    assert.equal(work("ch-1:3")[1].steerAllowed, undefined);
    assert.equal(work("ch-1:3")[1].interruptRequested, true);
    const key = randomUUID();
    const retry = () => post.inline("/" + id + "/replies", { body: "Follow up" }, 201, key);
    await retry();
    await retry();
    await post(id, { action: "resolve" });
    assert.equal(work("ch-1:1").length, 2);
    assert.equal(work("ch-1:3").length, 3);
    assert.equal((await post(id, { action: "reopen" }, 200, true)).deliveryFailed, undefined);
    const miss = await post(id, { action: "reply", body: "@antigravity:99" }, 200, true);
    assert.equal(miss.deliveryFailed, true);
    assert.equal(work("ch-1:3").length, 3);
    assert.equal((await f.run("SELECT count(*) AS n FROM data.messages WHERE channel_id=$1", [channelId]))[0].n, "1");

    // Durable offline replay: every delivered comment is persisted in data.agent_inbox
    // and replays cleanly on reconnect until acknowledged via legacy/inbox ack.
    const pendingBeforeAck = await listPendingAgentInboxWakes(env, {
      requestId: "replay-check-1",
      spaceId,
      channelId,
      instanceId: "ch-1:3",
      placement: ctx.placement,
    }, { database: ctx.deps.database });
    assert.equal(pendingBeforeAck.length, 3);
    const targetedEntry = pendingBeforeAck.find(
      entry => entry.payload?.xmatrixDocumentCommentDelivery?.interruptRequested === true,
    );
    assert.ok(targetedEntry, "expected durable inbox wake for targeted @antigravity:3 reply");
    const replayedFrame = inboxDelivery(agentInboxFrame(targetedEntry), ["agent_inbox_frame", "agent_inbox_instructions_v1"]);
    assert.equal(replayedFrame?.type, "channel_message_received");
    assert.equal(replayedFrame?.interruptRequested, true);
    for (const entry of pendingBeforeAck) {
      assert.equal(await acknowledgeAgentInboxWake(env, {
        requestId: `ack-${entry.inboxId}`.slice(0, 200),
        spaceId,
        channelId,
        inboxId: entry.inboxId,
        instanceId: "ch-1:3",
        placement: ctx.placement,
      }, { database: ctx.deps.database }), true);
    }
    const pendingAfterAck = await listPendingAgentInboxWakes(env, {
      requestId: "replay-check-2",
      spaceId,
      channelId,
      instanceId: "ch-1:3",
      placement: ctx.placement,
    }, { database: ctx.deps.database });
    assert.equal(pendingAfterAck.length, 0);
  } finally { await f.close(); }
});
