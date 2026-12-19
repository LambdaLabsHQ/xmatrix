import assert from "node:assert/strict";
import { integration, isolatedPostgres, seedMessageSpace } from "../../db/test/postgres-database.fixture.mjs";
import { PostgresFirstMessageLaunchChoiceRepository } from "@xmatrix/db";
import { summonFirstMessageHarness, dispatchProductMessageLaunches } from "../src/product-message-post-commit.ts";
import { dispatchProductAgentSystemNotice } from "../src/product-agent-mention-authority-adapter.ts";
import { postgresMessageAppend, postgresMessageHistory } from "../src/postgres-message-authority.ts";
import { recordingRuntimeNamespace } from "./support/runtime-namespace.mjs";

// Existing launch tests inject a notice collector, which cannot detect that
// the message authority refuses replies to xMatrix's own system summon.
integration("a refused first-message summon posts one receipt and finishes across a lost acknowledgement", async () => {
  const f = await isolatedPostgres("first_summon_notice", { shard: true });
  const space = "space", channelId = "channel", actorUserId = "owner", first = "first";
  const env = { RELAY_POSTGRES: { connectionString: f.url.toString() }, RELAY_POSTGRES_SHARD_ID: "shard-0" };
  const live = [];
  env.RELAY_RUNTIME = recordingRuntimeNamespace([], async (_cell, request) => {
    live.push(await request.json());
    return Response.json({ delivered: 1 });
  });
  const placement = { spaceId: space, shardId: "shard-0", placementEpoch: 1 };
  const dependencies = { database: f.session, placement };
  const append = (_env, _channel, command) => postgresMessageAppend(env, channelId, command, dependencies);
  const choices = new PostgresFirstMessageLaunchChoiceRepository(f.session, placement);
  const principal = { kind: "user", id: actorUserId };
  try {
    await seedMessageSpace(f.client, { space, channel: channelId, at: new Date().toISOString(), tables: [] });
    await f.run(`INSERT INTO control.channel_space_directory
      (channel_id,space_id,updated_at) VALUES ($1,$2,now())`, [channelId, space]);
    await f.run(`INSERT INTO data.space_members
      (space_id,user_id,role,version,email,display_name,created_at,updated_at)
      VALUES ($1,$2,'owner',1,'owner@example.test','Owner',now(),now())`, [space, actorUserId]);
    await append(env, channelId, { commandId: "first", messageId: first, channelId, principal, body: "Fix the build" });
    assert.deepEqual(await f.run("SELECT commit_certified FROM data.message_asks WHERE message_id=$1", [first]),
      [{ commit_certified: true }], "non-delivery evidence commits with the Human publication, before any post-commit work");
    await choices.open({ requestId: "open", channelId, messageId: first, authorUserId: actorUserId });
    await f.run(`UPDATE data.first_message_launch_choices SET deadline_at=clock_timestamp()-interval '1 second'
      WHERE channel_id=$1`, [channelId]);
    await choices.claim({ requestId: "choose", channelId, messageId: first, by: "jev", actorUserId, harness: "codex" });
    // The collaborative declaration is Human-authored. A stale decision must
    // not be allowed to append it even when the caller can edit the Channel.
    await f.run("UPDATE data.messages SET invocation_input_version=2,entity_version=2 WHERE message_id=$1", [first]);
    await assert.rejects(append(env, channelId, { commandId: "stale-append", messageId: "xmatrix-summon:first",
      channelId, principal, body: "@codex", afterMessageId: first, launch: true }),
    error => error.code === "invocation_source_unavailable");
    assert.equal((await f.run("SELECT count(*)::int AS n FROM data.messages"))[0].n, 1);
    await f.run("UPDATE data.messages SET invocation_input_version=1,entity_version=1 WHERE message_id=$1", [first]);
    let loseAcknowledgement = true;
    const ports = {
      append: async (...args) => Response.json(await append(...args)),
      postCommit: input => dispatchProductMessageLaunches(input, {
        registration: async () => ({ selectionCount: 1, prepared: [], rejected: [{ code: "registration_quota_exhausted" }] }),
      }, async notice => {
        await dispatchProductAgentSystemNotice({ ...notice, append });
        if (loseAcknowledgement) { loseAcknowledgement = false; throw new Error("lost receipt acknowledgement"); }
      }),
      summoned: (_env, where) => choices.summoned({ requestId: "summoned", ...where }),
    };
    const input = { env, channelId, messageId: first, actorUserId, harness: "codex" };
    await assert.rejects(summonFirstMessageHarness(input, ports));
    assert.equal((await f.run("SELECT summoned_at FROM data.first_message_launch_choices"))[0].summoned_at, null);
    await summonFirstMessageHarness(input, ports);
    await summonFirstMessageHarness(input, ports);
    assert.ok((await f.run("SELECT summoned_at FROM data.first_message_launch_choices"))[0].summoned_at);
    const history = await postgresMessageHistory(env, { channelId, principal, limit: 20 }, dependencies);
    assert.equal(history.messages.length, 3, "first message, collaborative summon and exactly one refusal receipt");
    const summon = history.messages.find(message => message.messageId === "xmatrix-summon:first");
    assert.ok(summon);
    assert.equal(summon.from.kind, "user");
    const notice = history.messages.find(message => message.body.startsWith("Agent launch failed:"));
    assert.ok(notice);
    assert.match(notice.body, /registration_quota_exhausted/);
    assert.equal(notice.messageResidual.appMetadata.sourceMessageId, "xmatrix-summon:first");
    assert.equal(notice.messageResidual.replyToMessageId, "xmatrix-summon:first");
    assert.ok(live.length > 0, "the refusal reaches online readers without a history reload");
    assert.equal(new Set(live.map(message => message.messageId)).size, 1);
    assert.equal(live[0].messageId, notice.messageId);
    assert.equal(live[0].body, notice.body);
    assert.equal(live[0].sequence, notice.sequence);
    assert.equal(live[0].metadata.xmatrixProvenance, "system_fact");
    assert.deepEqual(live[0].recipientUserIds, [actorUserId]);
    // Human summons retain their reply semantics through the same authority.
    await dispatchProductMessageLaunches({ ...input, messageId: first, body: "@codex task", senderKind: "user", senderId: actorUserId },
      { registration: async () => ({ selectionCount: 1, prepared: [], rejected: [{ code: "registration_daemon_offline" }] }) },
      notice => dispatchProductAgentSystemNotice({ ...notice, append }));
    const after = await postgresMessageHistory(env, { channelId, principal, limit: 20 }, dependencies);
    assert.equal(after.messages.find(message => message.body.includes("registration_daemon_offline")).messageResidual.replyToMessageId, first);
    // A live recipient can exit between publication and post-commit. Its old
    // message must never acquire an unaddressed action from that later state.
    const race = "exit-race";
    await f.run(`INSERT INTO data.channels(channel_id,space_id,name,name_key,mode,search_rank_sequence,version,metadata_json,created_at,updated_at)
      VALUES($1,$2,'Exit race',$1,'open',$1,1,'{}',now(),now())`, [race, space]);
    await f.run("INSERT INTO control.channel_space_directory(channel_id,space_id,updated_at) VALUES($1,$2,now())", [race, space]);
    await f.run(`INSERT INTO data.runs(run_id,owner_user_id,channel_id,status,version,metadata_json,created_at,updated_at)
      VALUES('exit-race:1#1',$1,$2,'running',1,'{}',now(),now())`, [actorUserId, race]);
    await f.run(`INSERT INTO data.instances(instance_id,run_id,channel_id,channel_instance_id,status,version,created_at,updated_at)
      VALUES('exit-race:1','exit-race:1#1',$1,1,'busy',1,now(),now())`, [race]);
    const raceBody = "Check the log";
    await postgresMessageAppend(env, race, { commandId: race, messageId: race, channelId: race, principal, body: raceBody }, dependencies);
    await f.run("UPDATE data.runs SET status='stopped' WHERE channel_id=$1", [race]);
    await f.run("UPDATE data.instances SET status='offline',rest_state='stopped' WHERE channel_id=$1", [race]);
    await dispatchProductMessageLaunches({ env, channelId: race, messageId: race, body: raceBody, actorUserId,
      senderKind: "user", senderId: actorUserId, sequence: 1 }, {
      registration: async () => ({ selectionCount: 0, prepared: [], rejected: [] }), newConversation: async () => {},
    });
    assert.deepEqual(await f.run("SELECT message_id FROM data.message_asks WHERE channel_id=$1", [race]), [],
      "an exited delivery recipient does not become failed-delivery evidence during post-commit");
  } finally { await f.close(); }
});
