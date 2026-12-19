import assert from "node:assert/strict";
import { digestCanonicalCloneCborV1 } from "@xmatrix/protocol";
import { createAuthorityDatabase, PostgresMessageAskRepository, PostgresFirstMessageLaunchChoiceRepository,
  readMessageAsks, readDueFirstMessageSummons } from "../dist/index.js";
import { recordMessageAskAtAppend } from "../dist/message-asks.js";
import { messageAuthoredForActor } from "../dist/message-invocation-selections.js";
import { initialMessageSource } from "../dist/runtime-initial-input.js";
import { fenceChannelRunsForStop } from "../dist/channel-stop-fence.js";
import { integration, isolatedPostgres, seedMessageSpace } from "./postgres-database.fixture.mjs";

// The owning SQL boundary must distinguish positive non-delivery evidence from
// missing tracking, and serialize explicit choice against edits, stops and Jev.
// Existing first-message tests cannot exercise later/named/welcome publications.
integration("unaddressed publications require one current author choice and never infer delivery from missing evidence", async t => {
  const f = await isolatedPostgres("message_asks", { shard: true });
  const database = createAuthorityDatabase({ connectionString: f.url.toString(), shardId: "shard-0" });
  const placement = { spaceId: "space", shardId: "shard-0", placementEpoch: 1 };
  const asks = new PostgresMessageAskRepository(database, placement);
  const choices = new PostgresFirstMessageLaunchChoiceRepository(database, placement);
  const body = "Find why the login test flakes";
  const request = (id, extra = {}) => ({ requestId: crypto.randomUUID(), channelId: id, messageId: id,
    actorUserId: "owner", body, ...extra });
  const tx = callback => database.transaction({ requestId: crypto.randomUUID(), operation: "ask.test", placement }, callback);
  const read = id => tx(transaction => readMessageAsks(transaction, id, [id], "owner"));
  const observe = (id, extra = {}) => tx(transaction => recordMessageAskAtAppend(transaction, { spaceId: "space", ...request(id, extra) }));
  const pick = (id, harness = "codex", extra = {}) => asks.claim(request(id, { harness, ...extra }));
  const channel = async (id, { metadata = {}, sequence = 2, age = 0, text = body, author = "owner", kind = "xmatrix.message.text" } = {}) => {
    await f.run(`INSERT INTO data.channels(channel_id,space_id,name,name_key,mode,search_rank_sequence,version,metadata_json,created_at,updated_at)
      VALUES($1,'space',$1,$1,'open',$1,1,$2::jsonb,now(),now())`, [id, JSON.stringify(metadata)]);
    await f.run(`INSERT INTO data.messages(space_id,channel_id,message_id,timeline_sequence,entity_version,author_kind,author_id,
      message_kind,content_hash,payload_kind,payload_ref,sent_at,updated_at,created_at,search_rank_sequence,body_hash)
      VALUES('space',$1,$1,$2,1,'user',$3,$4,'hash','inline','ref',now()-make_interval(secs => $5),now(),now(),$1,$6)`,
    [id, sequence, author, kind, age, await digestCanonicalCloneCborV1(text)]);
  };
  const authored = id => tx(transaction => messageAuthoredForActor(transaction, { spaceId: "space", channelId: id,
    messageId: `xmatrix-summon:${id}`, authorKind: "system", authorId: "xmatrix", actorUserId: "owner" }));
  try {
    await seedMessageSpace(f.client, { space: "space", channel: "seed", at: new Date().toISOString(), tables: [],
      members: [{ id: "owner", role: "owner" }, { id: "other", role: "member" }] });
    for (const harness of ["codex", "claude"]) {
      await f.run(`INSERT INTO data.agent_registrations(owner_user_id,machine_id,harness,version,created_at,updated_at)
        VALUES('owner','machine',$1,1,now(),now())`, [harness]);
      await f.run(`INSERT INTO data.space_agent_registrations(space_id,owner_user_id,machine_id,harness,display_name,configuration_json,version,created_at,updated_at)
        VALUES('space','owner','machine',$1,$1,'{}',1,now(),now())`, [harness]);
      await f.run(`INSERT INTO data.space_agent_registration_access(space_id,owner_user_id,machine_id,harness,
        grant_state,grant_revision,grant_limits,policy_state,policy_revision,policy_limits,updated_at)
        VALUES('space','owner','machine',$1,'active',1,'{}','enabled',1,'{}',now())`, [harness]);
    }
    await t.test("named, later and welcome messages get an explicit action; reload/connection alone chooses nothing", async () => {
      for (const [id, settings] of [["named", { sequence: 1 }], ["later", {}], ["welcome", { metadata: { welcome: true } }]]) {
        await channel(id, settings); await observe(id); await observe(id);
        assert.deepEqual(await read(id), [{ channelId: id, messageId: id, state: "unaddressed", canAsk: true }]);
        assert.equal((await f.run("SELECT count(*)::int AS n FROM data.first_message_launch_choices WHERE channel_id=$1", [id]))[0].n, 0);
      }
      const results = await Promise.allSettled([pick("named"), pick("named", "claude")]);
      assert.equal(results.filter(result => result.status === "fulfilled").length, 1);
      const [choice] = await f.run("SELECT chosen_harness FROM data.first_message_launch_choices WHERE channel_id='named'");
      await pick("named", choice.chosen_harness); // lost HTTP acknowledgement replays the exact decision
      assert.equal((await read("named"))[0].canAsk, false);
      assert.equal(await authored("named"), true);
      await assert.rejects(pick("later", "codex", { actorUserId: "other" }), error => error.code === "message_ask_unavailable");
    });
    await t.test("untracked history, controls, platform cards and active first-message decisions are never called unaddressed", async () => {
      for (const [id, settings] of [["old", { age: 120 }], ["untracked", {}], ["control", { text: "/stop all" }],
        ["connector", { text: "@github:comment:LambdaLabsHQ/xmatrix#1 hello" }], ["card", { kind: "xmatrix.onboarding" }], ["first", { sequence: 1, metadata: { autoName: true } }]]) {
        await channel(id, settings);
        if (id !== "untracked") await observe(id, { body: settings.text ?? body });
        assert.ok((await read(id)).every(ask => !ask.canAsk));
      }
      await choices.open({ requestId: "open", channelId: "first", messageId: "first", authorUserId: "owner" });
      await observe("first"); assert.equal((await read("first"))[0].canAsk, false);
      await choices.claim({ ...request("first"), by: "author" });
      await observe("first"); assert.equal((await read("first"))[0].canAsk, false, "Don't start is never reopened");
      await assert.rejects(pick("untracked"), error => error.code === "message_ask_unavailable");
    });
    await t.test("uncertified pre-cutover observations stay unknown and cannot authorize a new choice", async () => {
      await channel("uncertified"); await observe("uncertified");
      await f.run("UPDATE data.message_asks SET commit_certified=NULL WHERE message_id='uncertified'");
      assert.deepEqual(await read("uncertified"), []);
      await assert.rejects(pick("uncertified"), error => error.code === "message_ask_unavailable");
    });
    await t.test("follow-up speech cannot pick a second Agent while the Channel's first choice is still starting", async () => {
      await channel("followup", { sequence: 1, metadata: { autoName: true } });
      await f.run(`INSERT INTO data.messages SELECT
        (jsonb_populate_record(NULL::data.messages, to_jsonb(m) ||
          '{"message_id":"supplement","timeline_sequence":2,"search_rank_sequence":"supplement"}')).*
        FROM data.messages m WHERE m.message_id='followup'`);
      await observe("followup", { messageId: "supplement" });
      const readFollowup = () => tx(transaction => readMessageAsks(transaction, "followup", ["supplement"], "owner"));
      const pickFollowup = () => pick("followup", "claude", { messageId: "supplement" });
      // The first-message reader has not persisted its row yet.
      assert.equal((await readFollowup())[0].canAsk, false);
      await choices.open({ requestId: "followup-open", channelId: "followup", messageId: "followup", authorUserId: "owner" });
      assert.equal((await readFollowup())[0].canAsk, false);
      await choices.claim({ ...request("followup"), by: "author", harness: "codex" });
      assert.equal((await readFollowup())[0].canAsk, false);
      await assert.rejects(pickFollowup(), error => error.code === "message_ask_unavailable");
      // A failed dispatch with no receiver must still allow an explicit recovery.
      await choices.summoned({ requestId: "followup-summoned", channelId: "followup", messageId: "followup" });
      assert.equal((await readFollowup())[0].canAsk, true);
      await pickFollowup();
    });
    await t.test("a declined, failed, stale or expired startup leaves follow-up speech explicitly recoverable", async () => {
      for (const state of ["none", "failed", "stale", "expired"]) {
        const id = `recover-${state}`, messageId = `${id}-followup`;
        await channel(id, { sequence: 1, metadata: { autoName: true } });
        await choices.open({ requestId: `${id}-open`, channelId: id, messageId: id, authorUserId: "owner" });
        await f.run(`INSERT INTO data.messages SELECT
          (jsonb_populate_record(NULL::data.messages, to_jsonb(m) || $2::jsonb)).*
          FROM data.messages m WHERE m.message_id=$1`,
        [id, JSON.stringify({ message_id: messageId, timeline_sequence: 2, search_rank_sequence: messageId })]);
        await observe(id, { messageId });
        if (state === "none") await choices.claim({ ...request(id), by: "author" });
        if (state === "failed") await choices.fail({ requestId: `${id}-fail`, channelId: id, messageId: id, failureCode: "registration_not_found" });
        if (state === "stale") await f.run("UPDATE data.messages SET recalled_at=now() WHERE message_id=$1", [id]);
        if (state === "expired") await f.run("UPDATE data.first_message_launch_choices SET created_at=now()-interval '16 minutes' WHERE message_id=$1", [id]);
        assert.equal((await tx(transaction => readMessageAsks(transaction, id, [messageId], "owner")))[0].canAsk, true, state);
        await pick(id, "codex", { messageId });
      }
    });
    await t.test("concurrent choices on different publications share the Channel's pending launch", async () => {
      await channel("two-asks"); await observe("two-asks");
      await f.run(`INSERT INTO data.messages SELECT
        (jsonb_populate_record(NULL::data.messages, to_jsonb(m) ||
          '{"message_id":"other-ask","timeline_sequence":3,"search_rank_sequence":"other-ask"}')).*
        FROM data.messages m WHERE m.message_id='two-asks'`);
      await observe("two-asks", { messageId: "other-ask" });
      const results = await Promise.allSettled([pick("two-asks"), pick("two-asks", "claude", { messageId: "other-ask" })]);
      assert.equal(results.filter(result => result.status === "fulfilled").length, 1);
      const [winner] = await f.run("SELECT message_id,chosen_harness FROM data.first_message_launch_choices WHERE channel_id='two-asks'");
      await pick("two-asks", winner.chosen_harness, { messageId: winner.message_id });
      const other = winner.message_id === "two-asks" ? "other-ask" : "two-asks";
      assert.equal((await tx(transaction => readMessageAsks(transaction, "two-asks", [other], "owner")))[0].canAsk, false);
      await tx(transaction => fenceChannelRunsForStop(transaction, { spaceId: "space", channelId: "two-asks", actorUserId: "owner",
        sourceMessageId: "stop", at: new Date().toISOString(), scope: { kind: "channel" } }));
      assert.equal((await tx(transaction => readMessageAsks(transaction, "two-asks", [other], "owner")))[0].canAsk, true);
    });
    await t.test("a delayed first-message reader and the explicit action share one atomic decision", async () => {
      await channel("race", { sequence: 1 }); await observe("race");
      await choices.open({ requestId: "late-open", channelId: "race", messageId: "race", authorUserId: "owner" });
      await f.run("UPDATE data.first_message_launch_choices SET deadline_at=now()-interval '1 second' WHERE channel_id='race'");
      const [author, jev] = await Promise.allSettled([pick("race"),
        choices.claim({ ...request("race"), by: "jev", harness: "claude" })]);
      const [decision] = await f.run("SELECT choice,chosen_harness,chosen_by FROM data.first_message_launch_choices WHERE channel_id='race'");
      assert.equal(decision.choice, "start");
      assert.equal(Number(author.status === "fulfilled") + Number(jev.status === "fulfilled" && jev.value.claimed), 1);
      assert.equal(decision.chosen_harness, decision.chosen_by === "author" ? "codex" : "claude");
    });
    await t.test("an attachment without a caption can be asked explicitly, while an empty publication has no action", async () => {
      for (const id of ["attachment", "empty"]) await channel(id, { text: "" });
      await f.run(`UPDATE data.messages SET attachments_json='[{"attachmentId":"photo"}]' WHERE message_id='attachment'`);
      await observe("attachment", { body: "" });
      await observe("empty", { body: "" });
      assert.equal((await read("attachment"))[0].canAsk, true);
      assert.deepEqual(await read("empty"), []);
      await pick("attachment", "codex", { body: "" });
      assert.equal(await authored("attachment"), true);
    });
    await t.test("a failed first-message reading can be chosen explicitly and remains recoverable even when sent long ago", async () => {
      await channel("failed", { sequence: 1, metadata: { autoName: true } });
      await choices.open({ requestId: "failed-open", channelId: "failed", messageId: "failed", authorUserId: "owner" });
      await choices.fail({ requestId: "failed-read", channelId: "failed", messageId: "failed", failureCode: "registration_not_found" });
      await observe("failed"); assert.equal((await read("failed"))[0].canAsk, true);
      await f.run("UPDATE data.first_message_launch_choices SET created_at=now()-interval '1 day' WHERE channel_id='failed'");
      await pick("failed");
      await f.run("UPDATE data.first_message_launch_choices SET chosen_at=now()-interval '30 seconds' WHERE channel_id='failed'");
      assert.deepEqual(await tx(transaction => readDueFirstMessageSummons(transaction, "failed")),
        [{ messageId: "failed", authorUserId: "owner", harness: "codex" }]);
    });
    await t.test("edits, recall, grant loss and stop fence the original publication before delayed admission", async () => {
      for (const [id, mutation] of [["edit", "edited_at=now(),invocation_input_version=2,entity_version=2"],
        ["recall", "recalled_at=now()"], ["delete", "deleted_at=now()"]]) {
        await channel(id); await observe(id); await pick(id); assert.equal(await authored(id), true);
        await f.run(`UPDATE data.messages SET ${mutation} WHERE message_id=$1`, [id]);
        assert.equal(await authored(id), false);
        await assert.rejects(pick(id), error => error.code === "message_ask_unavailable");
      }
      await channel("stopped"); await observe("stopped"); await pick("stopped");
      await tx(transaction => fenceChannelRunsForStop(transaction, { spaceId: "space", channelId: "stopped", actorUserId: "owner",
        sourceMessageId: "stop", at: new Date().toISOString(), scope: { kind: "channel" } }));
      assert.equal(await authored("stopped"), false, "stop cancels an allocated choice even before a Run exists");
      assert.deepEqual(await tx(transaction => readDueFirstMessageSummons(transaction, "stopped")), []);
      await channel("revoked"); await observe("revoked");
      await f.run("UPDATE data.space_members SET role='viewer' WHERE user_id='owner'");
      assert.equal((await read("revoked"))[0].canAsk, false);
      await assert.rejects(choices.claimChannelAutoSummon(request("revoked", { harness: "codex" })),
        error => error.code === "channel_not_found");
      await assert.rejects(pick("revoked"), error => error.code === "channel_not_found");
      await f.run("UPDATE data.space_members SET role='owner' WHERE user_id='owner'");
    });
    await t.test("auto-summon and explicit Ask enforce the same origin until admission", async () => {
      for (const mode of ["manual", "automatic"]) for (const event of ["unchanged", "edit", "undo", "recall", "delete", "stop"]) {
        const id = `${mode}-${event}`, messageId = `xmatrix-summon:${id}`;
        await channel(id, { sequence: 1 }); await observe(id);
        if (mode === "manual") await pick(id);
        else assert.equal((await choices.claimChannelAutoSummon(request(id, { harness: "codex" }))).claimed, true);
        const source = { spaceId: "space", channelId: id, messageId, actorUserId: "owner" };
        await f.run(`INSERT INTO data.messages SELECT
          (jsonb_populate_record(NULL::data.messages, to_jsonb(m) || $2::jsonb)).*
          FROM data.messages m WHERE m.message_id=$1`,
        [id, JSON.stringify({ message_id: messageId, timeline_sequence: 2, search_rank_sequence: messageId })]);
        const initial = () => tx(t => initialMessageSource(t, source));
        assert.ok(await initial(), id);
        if (event === "stop") await tx(t => fenceChannelRunsForStop(t, { ...source, sourceMessageId: "stop",
          at: new Date().toISOString(), scope: { kind: "channel" } }));
        if (event === "edit" || event === "undo") {
          for (const text of event === "undo" ? ["changed", body] : ["changed"]) {
            await f.run(`UPDATE data.messages SET entity_version=entity_version+1,invocation_input_version=entity_version+1,
              body_hash=$2,edited_at=now() WHERE message_id=$1`, [id, await digestCanonicalCloneCborV1(text)]);
          }
        }
        if (event === "recall") await f.run("UPDATE data.messages SET recalled_at=now() WHERE message_id=$1", [id]);
        if (event === "delete") await f.run("UPDATE data.messages SET deleted_at=now() WHERE message_id=$1", [id]);
        const allowed = event === "unchanged";
        assert.equal(await authored(id), allowed, id);
        assert.equal(await tx(t => messageAuthoredForActor(t, { ...source, authorKind: "user", authorId: "owner" })), allowed, id);
        assert.equal(Boolean(await initial()), allowed, id);
        await f.run(`UPDATE data.first_message_launch_choices SET chosen_at=now()-interval '30 seconds',
          created_at=now()-interval '30 seconds' WHERE channel_id=$1`, [id]);
        assert.equal((await tx(t => readDueFirstMessageSummons(t, id))).length, allowed ? 1 : 0, id);
      }
    });
    await t.test("only the committed edit may win after undo, and an explicit decline stays closed", async () => {
      await channel("undo-before", { sequence: 1 });
      const auto = (id, inputVersion) => choices.claimChannelAutoSummon(request(id, { harness: "codex", inputVersion }));
      await f.run("UPDATE data.messages SET invocation_input_version=3,entity_version=3,edited_at=now() WHERE message_id='undo-before'");
      assert.equal((await auto("undo-before", 1)).claimed, false);
      assert.equal((await auto("undo-before", 3)).claimed, true);
      await f.run("UPDATE data.messages SET entity_version=4 WHERE message_id='undo-before'");
      assert.equal(await authored("undo-before"), true, "a presentation revision keeps the selected input valid");
      await channel("decline", { sequence: 1 });
      assert.equal((await choices.claim({ ...request("decline"), by: "author" })).claimed, true);
      assert.equal((await auto("decline", 1)).claimed, false);
    });
    await t.test("existing recipients keep their own delivery owner", async () => {
      await channel("sleeping");
      await f.run(`INSERT INTO data.instances(instance_id,run_id,channel_id,channel_instance_id,status,version,created_at,updated_at,rest_state)
        VALUES('sleeping:1','sleeping:1#1','sleeping',1,'offline',1,now(),now(),'sleeping')`);
      await observe("sleeping"); assert.deepEqual(await read("sleeping"), []);
    });
  } finally { await f.close(); }
});
