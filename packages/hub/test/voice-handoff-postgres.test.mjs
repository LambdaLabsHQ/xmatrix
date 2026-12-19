import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { integration, isolatedPostgres, seedMessageSpace } from "../../db/test/postgres-database.fixture.mjs";
import { Hono } from "hono";
import * as protocol from "@xmatrix/protocol";
import * as core from "@xmatrix/core-mbt";
import * as shared from "../src/index-shared.ts";
import * as voice from "../src/voice-handoff.ts";
import * as authority from "../src/voice-handoff-authority.ts";
import * as channel from "../src/channel-messages.ts";
import * as presentation from "../src/message-sender-presentation.ts";
import * as replies from "../src/product-cross-channel-reply.ts";
import { loadCommonJsSourceModule } from "./support/commonjs-source-module.mjs";
import { postgresMessageHistory } from "../src/postgres-message-authority.ts";
import { isVisibleDocumentChunk } from "../src/channel-document-adapter.ts";
import { renderLaunchContext } from "../src/agent-launch-context.ts";

// The runtime reads a real immutable source to bind the spawn and execution receipt. Testing
// the renderer alone misses lost launch evidence and permission failures on the block read.
integration("voice handoff preserves launch evidence on retry, is scoped to the caller, and leaves one visible block", async () => {
  const channelId = "channel", space = "space", callId = randomUUID(), voiceBlockId = randomUUID();
  const principal = { kind: "user", id: "owner" };
  const app = new Hono(), live = [], work = [];
  // Use real HTTP validation, authorization and PostgreSQL append. Capture outgoing
  // deliveries and launches instead of sending them to a runtime from the test.
  const modules = {
    "@xmatrix/protocol": protocol, "@xmatrix/core-mbt": core,
    "./index-shared": { ...shared, requireAuth: async () => ({ id: "owner", name: "Owner" }) },
    "./index-routes-channel-subscriptions": { registerChannelSubscriptionRoutes() {} },
    "./index-routes-channel-inline-comments": { registerChannelInlineCommentRoutes() {} },
    "./human-profile-store": { readStoredProfile: async () => null },
    "./voice-handoff": voice, "./voice-handoff-authority": authority,
    "./channel-messages": { ...channel, scheduleChannelLiveDelivery: (_env, _wait, _id, m) => live.push(m) },
    "./product-message-post-commit": { dispatchProductMessagePostCommit: async input => {
      work.push(input);
      return { refusals: [] };
    } },
    "./message-sender-presentation": presentation, "./product-cross-channel-reply": replies,
  };
  const routes = await loadCommonJsSourceModule(new URL("../src/index-routes-channel-messages.ts", import.meta.url),
    name => modules[name] ?? {});
  routes.registerChannelMessageRoutes(app);
  const f = await isolatedPostgres("voice_source", { shard: true });
  const env = { RELAY_POSTGRES: { connectionString: f.url.toString() }, RELAY_POSTGRES_SHARD_ID: "shard-0" };
  const post = async (payload, expected = 200) => {
    const response = await app.request("/api/channels/channel/messages", { method: "POST",
      headers: { "content-type": "application/json" }, body: JSON.stringify(payload) }, env);
    const result = await response.json();
    assert.equal(response.status, expected, JSON.stringify(result));
    return result.message;
  };
  try {
    const startedAt = new Date().toISOString();
    await seedMessageSpace(f.client, { space, channel: channelId, at: startedAt, tables: [],
      members: [{ id: "owner", role: "owner" }, { id: "other", role: "member" }] });
    await f.run("INSERT INTO control.channel_space_directory(channel_id,space_id,updated_at) VALUES ($1,$2,now())", [channelId, space]);
    await post({ clientMessageId: voiceBlockId, body: "**Voice transcript**\n\n- **You**: @codex Check launch",
      metadata: { voiceBlock: { callId, startedAt, segmentIndex: 1, mode: "global" } },
      fold: { defaultCollapsed: true, summary: "Check launch", kind: "voice" }, launch: false });
    assert.equal(work.length, 0);
    assert.equal(live[0].metadata.xmatrixProvenance, "system_fact");
    assert.equal(live[0].metadata.xmatrixFold.summary, "Check launch");
    const input = { callId, voiceBlockId };
    const authorize = (task, id = "owner") => authority.authorizeVoiceHandoff(env, channelId, id, task);
    assert.equal(await authorize(input, "other"), undefined);
    assert.equal(await authorize({ ...input, callId: randomUUID() }), undefined);
    const metadata = await authorize(input);
    assert.deepEqual(metadata?.xmatrixVoiceHandoff, input);
    const id = randomUUID();
    const payload = { clientMessageId: id, voiceHandoff: input, launch: true, body: "@codex\nCheck launch" };
    await post({ ...payload, metadata: {} }, 400);
    await post({ ...payload, voiceHandoff: { ...input, callId: "wrong" } }, 403);
    const handoff = () => post(payload);
    const first = await handoff();
    assert.equal((await handoff()).sequence, first.sequence);
    assert.deepEqual(await f.run("SELECT agent_invocation_targets_json->>'launch' AS launch FROM data.messages WHERE message_id=$1", [id]),
      [{ launch: "true" }]);
    const follow = { ...input, previousHandoffId: id };
    assert.deepEqual((await authorize(follow))?.xmatrixVoiceHandoff, follow);
    await post({ ...payload, clientMessageId: randomUUID(), body: "only today", voiceHandoff: follow });
    assert.equal(live.length, 3, "retry does not repeat the steer");
    assert.equal(first.messageId, id);
    assert.ok(work.length > 0 && work.every(request => request.voiceHandoff && request.skipFirstMessageAutoStart));
    const { messages } = await postgresMessageHistory(env, { channelId, principal, limit: 8 });
    assert.equal(messages.length, 3);
    assert.deepEqual(messages.filter(isVisibleDocumentChunk).map(m => m.messageId), [voiceBlockId]);
    const launch = renderLaunchContext({ channelId, complete: true, messages, startedForId: id, readAt: startedAt });
    assert.match(launch.startedForPrompt, /voice handoff/);
    assert.equal(launch.text, undefined);
    assert.ok(messages.every(m => !m.body.includes("end_call")));
  } finally { await f.close(); }
});
