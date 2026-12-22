import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { isAccountRevoked } from "@xmatrix/protocol";

import { spaceBilling } from "../../billing-official/dist/index.js";
import { prepareErasedAccountMessageProfile } from "../../hub/src/account-message-profile-erasure.ts";
import { decodeRelayV2MessagePayloadBundle, prepareRelayV2MessageRecord } from "../../hub/src/relay-v2-message-record.ts";
import {
  createAuthorityDatabase,
  PostgresAccountDeletionRepository,
  PostgresAppleBillingRepository,
  PostgresBillingRepository,
  PostgresSpaceControlRepository,
} from "../dist/index.js";
import { withIsolatedDb } from "./pg-seed.fixture.mjs";
import { integration } from "./postgres-database.fixture.mjs";

async function seedUsers(run, ids) {
  for (const id of ids) {
    await run(`INSERT INTO control.auth_users(id,name,email,email_verified,created_at,updated_at,handle) VALUES($1,$1,$1||'@example.test',true,now(),now(),$1)`, [id]);
    await run(`INSERT INTO control.auth_sessions(id,token,user_id,expires_at,created_at,updated_at) VALUES($1,$1,$2,now()+interval '1 day',now(),now())`, [`${id}-session`, id]);
    await run(`INSERT INTO control.auth_accounts(id,account_id,provider_id,user_id,created_at,updated_at) VALUES($1,$1,'test',$2,now(),now())`, [`${id}-provider`, id]);
  }
}

function withAccountFixture(prefix, fn, { users = ["delete-user", "other-user"], eraser } = {}) {
  return withIsolatedDb(prefix, async ({ run, db }) => {
    await seedUsers(run, users);
    const repo = new PostgresAccountDeletionRepository(db, [db], ["shard-0"], eraser);
    const target = users[0];
    const proof = { userId: target, sessionId: `${target}-session`, email: `${target}@example.test`, requestId: randomUUID(), receiptHash: "a".repeat(64) };
    const expectState = async (state, p = proof) => assert.deepEqual(await repo.status(p.requestId, p.receiptHash), { state });
    return fn({ run, db, repo, proof, expectState });
  }, { shard: true });
}

integration("account deletion: confirmation, erasure, revocation fences, stale sessions, blockers, leases, and multi-shard checks", async () => {
  // 1. Stale/foreign session refusal, pre-commit cancel, avatar failure resume, and full erasure + resurrection fences.
  await withAccountFixture("account_delete", async ({ run, db, repo, proof, expectState }) => {
    await run(`INSERT INTO data.machines(owner_user_id,machine_id,name) VALUES('delete-user','machine-a','Personal laptop'),('other-user','machine-b','Other laptop')`);
    await run(`INSERT INTO data.human_profiles(user_id,display_name,bio,handle_is_temporary,profile_version,updated_at) VALUES('delete-user','Private name','Private bio',false,1,now()),('other-user','Other name','Other bio',false,1,now())`);
    await run(`INSERT INTO data.space_billing_subscriptions(space_id,billing_owner_user_id,provider_customer_id,provider_subscription_id,provider_price_id,plan,status,seat_quantity,provider_event_created_at,version,created_at,updated_at)
      VALUES('billing-space','delete-user','customer','subscription','price','pro','active',1,now(),1,now(),now())`);
    assert.deepEqual(await repo.preview("delete-user"), { blockers: [] });
    await assert.rejects(repo.begin({ ...proof, email: "other-user@example.test" }), { code: "account_deletion_confirmation" });
    await assert.rejects(repo.begin({ ...proof, sessionId: "other-user-session" }), { code: "account_deletion_reauthenticate" });
    await run("UPDATE control.auth_sessions SET created_at=now()-interval '11 minutes' WHERE user_id='delete-user'");
    await assert.rejects(repo.begin(proof), { code: "account_deletion_reauthenticate" });
    await run("UPDATE control.auth_sessions SET created_at=now() WHERE user_id='delete-user'");

    // Pre-commit cancel recovers pending admission fence.
    await repo.begin(proof);
    await repo.begin(proof);
    await assert.rejects(repo.begin({ ...proof, receiptHash: "b".repeat(64) }), { code: "account_deletion_in_progress" });
    assert.deepEqual([await repo.cancel("other-user", proof.requestId, proof.receiptHash), await repo.cancel("delete-user", proof.requestId, proof.receiptHash)], [false, true]);
    await repo.advance("delete-user", async () => { throw new Error("cancelled must not erase"); });
    assert.equal(await repo.revoked("delete-user"), false);

    // Expired prepare lease cannot commit; then avatar failure pauses in committed until resumed.
    const nextProof = { ...proof, requestId: randomUUID() };
    await repo.begin(nextProof);
    const origPreview = repo.preview.bind(repo);
    repo.preview = async (u) => { const r = await origPreview(u); await run("UPDATE control.account_deletion_requests SET lease_until=now()-interval '1 second' WHERE user_id=$1", [u]); return r; };
    await repo.advance("delete-user", async () => { throw new Error("expired lease"); });
    assert.equal(await repo.revoked("delete-user"), false);
    await expectState("preparing", nextProof);
    repo.preview = origPreview;

    await assert.rejects(repo.advance("delete-user", async () => { throw new Error("storage unavailable"); }), /storage unavailable/);
    assert.deepEqual([await repo.revoked("delete-user"), await repo.pending()], [true, ["delete-user"]]);
    await expectState("committed", nextProof);
    assert.equal(await repo.cancel("delete-user", nextProof.requestId, nextProof.receiptHash), false);

    // Concurrent worker lease exclusion + completion.
    let entered, resume, sweeps = 0;
    const started = new Promise((r) => { entered = r; }), held = new Promise((r) => { resume = r; });
    const first = repo.advance("delete-user", async () => { sweeps++; entered(); await held; return true; });
    await started;
    await repo.advance("delete-user", async () => { throw new Error("must not enter held lease"); });
    resume(); await first;
    assert.equal(sweeps, 1);
    await expectState("completed", nextProof);
    assert.equal(await repo.status(nextProof.requestId, "b".repeat(64)), null);
    await repo.advance("delete-user", async () => { throw new Error("completed must not rerun"); });

    for (const [table, col] of [["auth_users", "id"], ["auth_sessions", "user_id"], ["auth_accounts", "user_id"]]) {
      assert.deepEqual([
        (await run(`SELECT count(*)::int AS n FROM control.${table} WHERE ${col}='delete-user'`))[0].n,
        (await run(`SELECT count(*)::int AS n FROM control.${table} WHERE ${col}='other-user'`))[0].n,
      ], [0, 1]);
    }
    assert.deepEqual(await run("SELECT name FROM data.machines WHERE owner_user_id='delete-user'"), []);
    assert.deepEqual(await run("SELECT user_id,display_name FROM data.human_profiles"), [{ user_id: "other-user", display_name: "Other name" }]);
    assert.deepEqual(await run("SELECT status,billing_owner_user_id FROM data.space_billing_subscriptions WHERE space_id='billing-space'"), [{ status: "active", billing_owner_user_id: "delete-user" }]);
    await assert.rejects(run(`INSERT INTO data.human_profiles(user_id,display_name,handle_is_temporary,profile_version,updated_at) VALUES('delete-user','Late',false,2,now())`), /closing or deleted/);
    await assert.rejects(run(`INSERT INTO control.auth_users(id,name,email,created_at,updated_at) VALUES('delete-user','Res','new@example.test',now(),now())`), /closing or deleted/);
    await assert.rejects(run(`INSERT INTO control.apple_account_tokens(app_account_token,space_id,owner_user_id) VALUES($1,'retired-space','delete-user')`, [randomUUID()]), /closing or deleted/);

    // Every revocation reader agrees with isAccountRevoked(state).
    const apple = new PostgresAppleBillingRepository(db, new PostgresBillingRepository(db, "shard-0"));
    const token = randomUUID();
    await run(`INSERT INTO control.apple_account_tokens(app_account_token,space_id,owner_user_id) VALUES($1,'apple-space','other-user')`, [token]);
    for (const state of ["preparing", "blocked", "committed", "completed"]) {
      await run(`INSERT INTO control.account_deletion_requests(user_id,request_id,state,receipt_hash) VALUES('other-user',$1,$2,$3) ON CONFLICT (user_id) DO UPDATE SET state=EXCLUDED.state`, [randomUUID(), state, "c".repeat(64)]);
      assert.equal(await repo.revoked("other-user"), isAccountRevoked(state), state);
      assert.equal((await apple.resolve(randomUUID(), token)).accountDeleted, isAccountRevoked(state), state);
    }
  });

  // 2. Owned Spaces, pending Machine actions, non-owner self-leave, and unbound shard fail-closed.
  await withAccountFixture("account_blockers", async ({ run, db, repo, proof, expectState }) => {
    const spaces = new PostgresSpaceControlRepository(db, "shard-0");
    await spaces.createSpace({ requestId: randomUUID(), commandId: randomUUID(), spaceId: "owned-space", ownerUserId: "delete-user", name: "Keep" });
    await repo.begin(proof); await repo.advance("delete-user", async () => { throw new Error("blocked"); });
    await expectState("blocked");
    assert.equal(await repo.revoked("delete-user"), false);
    assert.equal((await run("SELECT count(*)::int n FROM data.account_deletion_fences"))[0].n, 0);
    await assert.rejects(spaces.mutateMembership({ requestId: randomUUID(), commandId: randomUUID(), actorUserId: "delete-user", userId: "delete-user", spaceId: "owned-space", kind: "space_member_remove", at: new Date().toISOString() }), /owner membership/);
    await spaces.createSpace({ requestId: randomUUID(), commandId: randomUUID(), spaceId: "other-space", ownerUserId: "other-user", name: "Other" });
    await spaces.mutateMembership({ requestId: randomUUID(), commandId: randomUUID(), actorUserId: "other-user", userId: "delete-user", spaceId: "other-space", kind: "space_member_put", role: "member", at: new Date().toISOString() });
    await assert.rejects(spaces.mutateMembership({ requestId: randomUUID(), commandId: randomUUID(), actorUserId: "delete-user", userId: "other-user", spaceId: "other-space", kind: "space_member_remove", at: new Date().toISOString() }));
    await spaces.mutateMembership({ requestId: randomUUID(), commandId: randomUUID(), actorUserId: "delete-user", userId: "delete-user", spaceId: "other-space", kind: "space_member_remove", at: new Date().toISOString() });
    assert.equal((await run("SELECT count(*)::int n FROM data.space_members WHERE space_id='other-space' AND user_id='delete-user'"))[0].n, 0);

    await run(`INSERT INTO data.machine_daemon_commands(command_id,owner_user_id,machine_id,command_type,payload_json,status,attempts,version,created_at,updated_at) VALUES('action','other-user','m','worktree_action','{}','pending',0,1,now(),now())`);
    const otherProof = { userId: "other-user", sessionId: "other-user-session", email: "other-user@example.test", requestId: randomUUID(), receiptHash: "d".repeat(64) };
    await repo.begin(otherProof); await repo.advance("other-user", async () => true);
    await expectState("blocked", otherProof);
    assert.equal((await run("SELECT status FROM data.machine_daemon_commands WHERE command_id='action'"))[0].status, "pending");

    await run("INSERT INTO control.postgres_shards(shard_id,state,capacity_class,created_at,updated_at) VALUES('shard-1','active','test',now(),now())");
    await assert.rejects(repo.preview("delete-user"), { code: "account_deletion_unavailable" });
    await assert.rejects(repo.advance("delete-user", async () => true), { code: "account_deletion_unavailable" });
  });

  // 3. Bounded private cleanup, Space deletion restore scrubbing, and join-request profile scrubbing.
  await withAccountFixture("account_bounded_cleanup", async ({ run, db, repo, proof, expectState }) => {
    const spaces = new PostgresSpaceControlRepository(db, "shard-0");
    await spaces.createSpace({ requestId: randomUUID(), commandId: randomUUID(), spaceId: "shared-space", ownerUserId: "other-user", name: "Shared" });
    await spaces.mutateMembership({ requestId: randomUUID(), commandId: randomUUID(), actorUserId: "other-user", userId: "delete-user", spaceId: "shared-space", kind: "space_member_put", role: "member", at: new Date().toISOString() });
    await run("UPDATE data.space_members SET email='private@example.test',display_name='Private',avatar_url='https://e.test/a' WHERE user_id='delete-user'");
    await spaces.mutateSpace({ requestId: randomUUID(), commandId: randomUUID(), actorUserId: "other-user", spaceId: "shared-space", kind: "space_delete", at: new Date().toISOString() });
    await run(`INSERT INTO data.space_deletions(space_id,space_name,owner_user_id,requested_at,purge_after,state,members_json,automations_json,version,updated_at)
      SELECT 'scheduled-'||n,space_name,owner_user_id,requested_at,purge_after,state,members_json,automations_json,version,updated_at FROM data.space_deletions CROSS JOIN generate_series(1,5) n WHERE space_id='shared-space'`);
    await run(`INSERT INTO data.user_space_locale_preferences(space_id,user_id,version,created_at,updated_at) SELECT 'space-'||n,'delete-user',1,now(),now() FROM generate_series(1,501) n`);
    await run(`INSERT INTO data.space_join_requests(join_request_id,space_id,invite_id,user_id,role,status,email,display_name,avatar_url,version,created_at)
      SELECT 'req-'||n,'shared-'||n,'inv','delete-user','member','pending','p@e.test','P','https://e.test/a',1,now() FROM generate_series(1,501) n`);
    await run(`INSERT INTO data.space_join_requests(join_request_id,space_id,invite_id,user_id,role,status,email,display_name,avatar_url,version,created_at)
      VALUES('other-req','shared','inv','other-user','member','approved','o@e.test','O','https://e.test/o',1,now())`);

    await repo.begin(proof); await repo.advance("delete-user", async () => true);
    await expectState("committed");
    await assert.rejects(run(`INSERT INTO data.user_space_locale_preferences(space_id,user_id,version,created_at,updated_at) VALUES('new','delete-user',1,now(),now())`), /closing or deleted/);
    await assert.rejects(run(`INSERT INTO data.space_join_requests(join_request_id,space_id,invite_id,user_id,role,status,email,version,created_at) VALUES('late','s','i','delete-user','member','pending','p@e.test',1,now())`), /closing or deleted/);
    for (let i = 0; i < 6; i++) {
      if ((await repo.status(proof.requestId, proof.receiptHash)).state === "completed") break;
      await repo.advance("delete-user", async () => true);
    }
    await expectState("completed");
    assert.equal((await run("SELECT count(*)::int n FROM data.user_space_locale_preferences WHERE user_id='delete-user'"))[0].n, 0);
    assert.equal((await run("SELECT count(*)::int n FROM data.space_join_requests WHERE user_id='delete-user' AND (email IS NOT NULL OR display_name IS NOT NULL OR avatar_url IS NOT NULL)"))[0].n, 0);
    assert.deepEqual((await run("SELECT email,status FROM data.space_join_requests WHERE user_id='other-user'"))[0], { email: "o@e.test", status: "approved" });
    await spaces.restoreSpace({ requestId: randomUUID(), commandId: randomUUID(), actorUserId: "other-user", spaceId: "shared-space", at: new Date().toISOString() });
    assert.deepEqual((await run("SELECT user_id FROM data.space_members WHERE space_id='shared-space' ORDER BY user_id")).map((x) => x.user_id), ["other-user"]);
  });

  // 4. Multi-shard physical ownership check & remote private-row erasure.
  await withAccountFixture("account_multi", async ({ run, db, proof }) => {
    await withIsolatedDb("account_remote", async ({ run: rRun, url: rUrl }) => {
      for (const q of [run, rRun]) await q("INSERT INTO control.postgres_shards(shard_id,state,capacity_class,created_at,updated_at) VALUES('shard-1','active','test',now(),now())");
      await rRun("INSERT INTO control.postgres_local_identity(singleton,shard_id,created_at) VALUES(true,'shard-1',now())");
      const shard = createAuthorityDatabase({ connectionString: rUrl.toString(), shardId: "shard-1" });
      const multi = new PostgresAccountDeletionRepository(db, [db, shard], ["shard-0", "shard-1"]);
      await rRun(`INSERT INTO data.spaces(space_id,owner_user_id,name,search_rank_sequence,version,created_at,updated_at) VALUES('remote-space','delete-user','Remote','r-rank',1,now(),now())`);
      assert.ok((await multi.preview("delete-user")).blockers.some((b) => b.kind === "owned_space" && b.spaceId === "remote-space"));
      await multi.begin(proof); await multi.advance("delete-user", async () => true);
      assert.deepEqual(await multi.status(proof.requestId, proof.receiptHash), { state: "blocked" });
      await rRun("DELETE FROM data.spaces WHERE space_id='remote-space'");
      await rRun(`INSERT INTO data.user_space_locale_preferences(space_id,user_id,version,created_at,updated_at) VALUES('remote-space','delete-user',1,now(),now()),('remote-space','other-user',1,now(),now())`);
      const retry = { ...proof, requestId: randomUUID() };
      await multi.begin(retry); await multi.advance("delete-user", async () => true);
      assert.deepEqual(await multi.status(retry.requestId, retry.receiptHash), { state: "completed" });
      assert.deepEqual((await rRun("SELECT user_id FROM data.user_space_locale_preferences")).map((x) => x.user_id), ["other-user"]);
      await assert.rejects(rRun(`INSERT INTO data.spaces(space_id,owner_user_id,name,search_rank_sequence,version,created_at,updated_at) VALUES('res','delete-user','No','nr',1,now(),now())`), /closing or deleted/);
    }, { shard: true, authority: false });
  });
});

integration("account deletion erases canonical Human/Agent message profiles, replay copies, corrupt-row fairness, and pre-upgrade backfill", async () => {
  const seedMsg = async (run, id, sequence, kind = "user", owner = "gone") => {
    const sender = kind === "user"
      ? { userId: owner, label: `Private ${owner}`, email: `${owner}@example.test`, avatarUrl: "/personal.png", bio: "private bio" }
      : { kind: "agent", userId: owner, email: `${owner}@example.test`, agentName: "codex", label: "codex:4", model: "configured-model", instanceId: id };
    const input = { messageId: id, channelId: "channel", timelineSequence: sequence, senderKind: kind, senderId: kind === "user" ? owner : id, messageKind: "text", payloadSchemaVersion: 1, entityVersion: 1, sentAt: "2026-10-09T00:00:00.000Z", editedAt: null, body: `Shared text ${id} 🎉`, senderSnapshot: sender, residual: { replyToMessageId: "original" } };
    const p = await prepareRelayV2MessageRecord(input);
    await run(`INSERT INTO data.messages(space_id,channel_id,message_id,timeline_sequence,entity_version,author_kind,author_id,message_kind,content_hash,payload_kind,payload_ref,sent_at,updated_at,search_rank_sequence,codec_id,payload_schema_version,field_presence_base64,payload_bundle_base64,body_hash,sender_snapshot_digest,record_digest,record_encoded_bytes,created_at,preview_json,invocation_input_version)
      VALUES('shared','channel',$1,$2,1,$3,$4,'text',$5,'hot-inline',$1,$6,$6,$7,$8,1,$9,$10,$5,$11,$12,$13,$6,$14::jsonb,1)`,
    [id, sequence, kind, input.senderId, p.bodyHash, input.sentAt, `rank:${id}`, p.codecId, Buffer.from(p.fieldPresenceBytes).toString("base64url"), Buffer.from(p.payloadBundleBytes).toString("base64url"), p.senderSnapshotDigest, p.recordDigest, p.recordEncodedBytes, JSON.stringify({ bodyPreview: input.body, senderSnapshot: sender })]);
    const receipt = { messageId: id, channelId: "channel", sequence, entityVersion: 1, senderSnapshot: sender, recordDigest: p.recordDigest, replyOrigin: { channelId: "origin", replier: sender } };
    await run(`INSERT INTO data.idempotency_keys(space_id,idempotency_key,command_kind,request_digest,result_json,created_at,expires_at) VALUES('shared',$1,'message-append',$2,$3::jsonb,now(),now()+interval '1 day')`, [id, "a".repeat(64), JSON.stringify(receipt)]);
    await run(`INSERT INTO data.outbox(outbox_id,space_id,topic,aggregate_kind,aggregate_id,aggregate_sequence,payload_json,status,attempts,available_at,created_at,updated_at) VALUES($1,'shared','message','message',$2,$3,$4::jsonb,'pending',0,now(),now(),now())`, [`message:shared:${id}:1`, id, sequence, JSON.stringify(receipt)]);
    return { input, p, sender };
  };

  await withAccountFixture("profile_erase", async ({ run, db, repo, proof, expectState }) => {
    await new PostgresSpaceControlRepository(db, "shard-0").createSpace({ requestId: randomUUID(), commandId: randomUUID(), spaceId: "shared", ownerUserId: "other", name: "Shared" });
    const before = [];
    for (let i = 1; i <= 9; i++) before.push(await seedMsg(run, `own-${i}`, i, i === 9 ? "agent" : "user"));
    const other = await seedMsg(run, "other-message", 10, "user", "other");
    await run(`INSERT INTO data.channel_documents(space_id,channel_id,storage_mode) VALUES('shared','channel','document')`);
    await run(`INSERT INTO data.channel_document_blocks(space_id,channel_id,block_id,position,entity_version,author_kind,author_id,body,created_at,updated_at)
      SELECT space_id,channel_id,message_id,timeline_sequence::text,entity_version,author_kind,author_id,preview_json->>'bodyPreview',created_at,updated_at FROM data.messages`);
    await run(`INSERT INTO data.idempotency_keys(space_id,idempotency_key,command_kind,request_digest,result_json,created_at,expires_at)
      SELECT 'shared','hist-'||n,'message-append',$1,jsonb_build_object('messageId','own-1','senderSnapshot',$2::jsonb),now(),now()+interval '1 day' FROM generate_series(1,500) n`, ["b".repeat(64), JSON.stringify(before[0].sender)]);

    await repo.begin(proof); await repo.advance("gone", async () => true);
    await expectState("committed");
    await repo.advance("gone", async () => true);
    if ((await repo.status(proof.requestId, proof.receiptHash)).state !== "completed") await repo.advance("gone", async () => true);
    await expectState("completed");
    assert.deepEqual(await run(`SELECT content_revision::int, count(*)::int AS changed FROM data.channel_documents JOIN data.channel_document_blocks USING(space_id,channel_id) WHERE channel_id='channel' AND entity_version=2 GROUP BY content_revision`), [{ content_revision: 9, changed: 9 }]);

    const rows = await run(`SELECT message_id,payload_bundle_base64,body_hash,sender_snapshot_digest,record_digest,field_presence_base64,entity_version,preview_json,invocation_input_version FROM data.messages ORDER BY timeline_sequence`);
    for (let i = 0; i < 9; i++) {
      const row = rows[i], bundle = decodeRelayV2MessagePayloadBundle(Buffer.from(row.payload_bundle_base64, "base64url"));
      assert.deepEqual([bundle.body, bundle.residual, row.body_hash, Number(row.entity_version), Number(row.invocation_input_version)], [before[i].input.body, before[i].input.residual, before[i].p.bodyHash, 2, 1]);
      assert.equal(bundle.senderSnapshot.email, i === 8 ? undefined : "");
      assert.equal(i === 8 ? bundle.senderSnapshot.agentName : bundle.senderSnapshot.label, i === 8 ? "codex" : "Deleted account");
      assert.equal(JSON.stringify(bundle.senderSnapshot).includes("Private gone"), false);
      const regen = await prepareRelayV2MessageRecord({ ...before[i].input, entityVersion: 2, senderSnapshot: bundle.senderSnapshot });
      assert.deepEqual([row.record_digest, row.sender_snapshot_digest], [regen.recordDigest, regen.senderSnapshotDigest]);
    }
    assert.equal(rows[9].payload_bundle_base64, Buffer.from(other.p.payloadBundleBytes).toString("base64url"));
    for (const [table, col] of [["idempotency_keys", "result_json"], ["outbox", "payload_json"]]) {
      for (const { copy } of await run(`SELECT ${col} AS copy FROM data.${table} WHERE ${col}->>'messageId' LIKE 'own-%'`)) {
        assert.deepEqual([copy.senderSnapshot, copy.replyOrigin?.replier], [undefined, undefined]);
      }
    }
    await assert.rejects(seedMsg(run, "late", 11), /closing or deleted/);
    await assert.rejects(seedMsg(run, "late-agent", 12, "agent"), /closing or deleted/);
  }, { users: ["gone", "other"], eraser: prepareErasedAccountMessageProfile });

  // Corrupt payload doesn't starve other pending deletions + pre-upgrade completed deletion backfill.
  await withAccountFixture("profile_corrupt", async ({ run, db, repo, proof, expectState }) => {
    await new PostgresSpaceControlRepository(db, "shard-0").createSpace({ requestId: randomUUID(), commandId: randomUUID(), spaceId: "shared", ownerUserId: "other", name: "Shared" });
    await seedMsg(run, "own", 1); const other = await seedMsg(run, "untouched", 2, "user", "other");
    await run(`UPDATE data.messages SET payload_bundle_base64='AA' WHERE message_id='own'`);
    await repo.begin(proof);
    await repo.begin({ ...proof, userId: "other", sessionId: "other-session", email: "other@example.test", requestId: randomUUID(), receiptHash: "e".repeat(64) });
    await assert.rejects(repo.advance("gone", async () => true));
    await expectState("committed");
    assert.equal((await run(`SELECT payload_bundle_base64 FROM data.messages WHERE message_id='untouched'`))[0].payload_bundle_base64, Buffer.from(other.p.payloadBundleBytes).toString("base64url"));
    assert.deepEqual(await repo.pending(), ["other", "gone"]);
  }, { users: ["gone", "other"], eraser: prepareErasedAccountMessageProfile });

  await withAccountFixture("profile_preupgrade", async ({ run, db, repo, proof, expectState }) => {
    await new PostgresSpaceControlRepository(db, "shard-0").createSpace({ requestId: randomUUID(), commandId: randomUUID(), spaceId: "shared", ownerUserId: "other", name: "Shared" });
    await seedMsg(run, "historical", 1);
    await run(`INSERT INTO data.account_deletion_fences(user_id,request_id,committed,cleaned) VALUES('gone',$1,true,true)`, [proof.requestId]);
    await run(`DELETE FROM control.auth_users WHERE id='gone'`);
    await run(`INSERT INTO control.account_deletion_requests(user_id,request_id,state,receipt_hash,committed_at,completed_at,avatar_cleanup_done) VALUES('gone',$1,'completed',$2,now()-interval '2 days',now()-interval '2 days',true)`, [proof.requestId, proof.receiptHash]);
    assert.deepEqual(await repo.pending(), ["gone"]);
    await repo.advance("gone", async () => true);
    assert.equal((await run(`SELECT preview_json FROM data.messages WHERE message_id='historical'`))[0].preview_json.senderSnapshot.label, "Deleted account");
    await expectState("completed");
    assert.deepEqual(await repo.pending(), []);
  }, { users: ["gone", "other"], eraser: prepareErasedAccountMessageProfile });
});

integration("account Space closure: billed owner closure, forged/expired guards, pending checkout, admin solo closure, and deletion fence", async () => {
  const withClose = (fn) => withAccountFixture("account_space_close", async ({ run, db, repo }) => {
    const spaces = new PostgresSpaceControlRepository(db, "shard-0", spaceBilling);
    await spaces.createSpace({ requestId: randomUUID(), commandId: randomUUID(), spaceId: "owned", ownerUserId: "owner", name: "My work" });
    await spaces.createSpace({ requestId: randomUUID(), commandId: randomUUID(), spaceId: "other-work", ownerUserId: "other", name: "Other work" });
    const confirmation = { userId: "owner", sessionId: "owner-session", email: "owner@example.test", spaceId: "owned", name: "My work" };
    const closeSpace = (accountClosure, extra = {}) => spaces.mutateSpace({
      requestId: randomUUID(), commandId: randomUUID(), actorUserId: "owner", spaceId: "owned",
      kind: "space_delete", at: new Date().toISOString(), ...extra, ...(accountClosure ? { accountClosure } : {}),
    });
    return fn({ run, spaces, accounts: repo, confirmation, closeSpace });
  }, { users: ["owner", "other"] });

  for (const provider of ["stripe", "apple"]) {
    await withClose(async ({ run, spaces, accounts, confirmation, closeSpace }) => {
      await run(`INSERT INTO data.space_billing_subscriptions(space_id,billing_owner_user_id,billing_provider,provider_customer_id,provider_subscription_id,provider_price_id,plan,status,seat_quantity,provider_event_created_at,version,created_at,updated_at) VALUES('owned','owner',$1,'c','s','p','pro','active',1,now(),1,now(),now())`, [provider]);
      await assert.rejects(closeSpace(), /Cancel the Space subscription/);
      const auth = await accounts.authorizeSpaceClosure(confirmation);
      assert.equal((await closeSpace(auth)).deletion.state, "scheduled");
      assert.deepEqual((await accounts.preview("owner")).blockers, []);
      const proof = { userId: "owner", sessionId: "owner-session", email: "owner@example.test", requestId: randomUUID(), receiptHash: "a".repeat(64) };
      await accounts.begin(proof); await accounts.advance("owner", async () => true);
      assert.deepEqual(await accounts.status(proof.requestId, proof.receiptHash), { state: "completed" });
      assert.deepEqual(await run("SELECT billing_provider,status FROM data.space_billing_subscriptions WHERE space_id='owned'"), [{ billing_provider: provider, status: "active" }]);
      await assert.rejects(spaces.restoreSpace({ requestId: randomUUID(), commandId: randomUUID(), actorUserId: "owner", spaceId: "owned", at: new Date().toISOString() }));
    });
  }

  // Forged/stale/expired closure grants, pending checkout guard, and deletion fence race.
  await withClose(async ({ run, spaces, accounts, confirmation, closeSpace }) => {
    await assert.rejects(accounts.authorizeSpaceClosure({ ...confirmation, email: "other@example.test" }), { code: "account_deletion_confirmation" });
    await assert.rejects(accounts.authorizeSpaceClosure({ ...confirmation, sessionId: "other-session" }), { code: "account_deletion_reauthenticate" });
    await run("UPDATE control.auth_sessions SET created_at=now()-interval '11 minutes' WHERE user_id='owner'");
    await assert.rejects(accounts.authorizeSpaceClosure(confirmation), { code: "account_deletion_reauthenticate" });
    await run("UPDATE control.auth_sessions SET created_at=now() WHERE user_id='owner'");
    await assert.rejects(closeSpace({}), { code: "account_space_confirmation" });
    const auth = await accounts.authorizeSpaceClosure(confirmation);
    await assert.rejects(closeSpace(JSON.parse(JSON.stringify(auth))), { code: "account_space_confirmation" });
    await assert.rejects(closeSpace(auth, { spaceId: "other-work" }), { code: "account_space_confirmation" });
    const foreign = await accounts.authorizeSpaceClosure({ ...confirmation, spaceId: "other-work", name: "Other work" });
    await assert.rejects(closeSpace(foreign, { spaceId: "other-work" }), { code: "forbidden" });
    await assert.rejects(closeSpace(await accounts.authorizeSpaceClosure({ ...confirmation, name: "Old name" })), { code: "account_space_confirmation" });
    const nowFn = Date.now; try { Date.now = () => nowFn() + 30_001; await assert.rejects(closeSpace(auth), { code: "account_space_confirmation" }); } finally { Date.now = nowFn; }

    await run(`INSERT INTO data.space_billing_checkout_intents(checkout_intent_id,space_id,billing_owner_user_id,provider_checkout_session_id,provider_price_id,plan,billing_interval,seat_quantity,status,expires_at,created_at,updated_at) VALUES('ck','owned','owner','s','p','pro','month',1,'created',now()+interval '1 hour',now(),now())`);
    await assert.rejects(closeSpace(await accounts.authorizeSpaceClosure(confirmation)), /active billing checkout/);
    await run("UPDATE data.space_billing_checkout_intents SET status='expired',created_at=now()-interval '2 hours',expires_at=now()-interval '1 minute' WHERE checkout_intent_id='ck'");
    await closeSpace(await accounts.authorizeSpaceClosure(confirmation));
    await spaces.restoreSpace({ requestId: randomUUID(), commandId: randomUUID(), actorUserId: "owner", spaceId: "owned", at: new Date().toISOString() });

    const preFenceAuth = await accounts.authorizeSpaceClosure(confirmation);
    const p = { userId: "owner", sessionId: "owner-session", email: "owner@example.test", requestId: randomUUID(), receiptHash: "b".repeat(64) };
    await accounts.begin(p);
    await assert.rejects(accounts.authorizeSpaceClosure(confirmation), { code: "account_deletion_in_progress" });
    await run("INSERT INTO data.account_deletion_fences(user_id,request_id) VALUES('owner',$1)", [p.requestId]);
    await assert.rejects(closeSpace(preFenceAuth), { code: "conflict" });
  });

  // Admin solo closure & email re-signup.
  await withClose(async ({ run, spaces, accounts, closeSpace }) => {
    await spaces.mutateMembership({ requestId: randomUUID(), commandId: randomUUID(), actorUserId: "owner", userId: "other", spaceId: "owned", kind: "space_member_put", role: "member", at: new Date().toISOString() });
    assert.equal((await accounts.adminInspect("owner")).ownedSpaces[0]?.members, 2);
    await assert.rejects(closeSpace(await accounts.authorizeAdminSoloSpaceClosure({ targetUserId: "owner", spaceId: "owned", name: "My work" })), { code: "admin_delete_shared_owned_space" });
    await spaces.mutateMembership({ requestId: randomUUID(), commandId: randomUUID(), actorUserId: "owner", userId: "other", spaceId: "owned", kind: "space_member_remove", at: new Date().toISOString() });
    await run(`INSERT INTO data.space_billing_subscriptions(space_id,billing_owner_user_id,billing_provider,provider_customer_id,provider_subscription_id,provider_price_id,plan,status,seat_quantity,provider_event_created_at,version,created_at,updated_at) VALUES('owned','owner','stripe','c','s','p','pro','active',1,now(),1,now(),now())`);
    assert.equal((await accounts.adminInspect("owner")).ownedSpaces[0]?.hasPaidSubscription, true);
    await assert.rejects(closeSpace(await accounts.authorizeAdminSoloSpaceClosure({ targetUserId: "owner", spaceId: "owned", name: "My work" })), /Cancel the Space subscription/);
    await run("UPDATE data.space_billing_subscriptions SET billing_provider='grant' WHERE space_id='owned'");
    await run("UPDATE control.auth_sessions SET created_at=now()-interval '2 hours' WHERE user_id='owner'");
    assert.equal((await closeSpace(await accounts.authorizeAdminSoloSpaceClosure({ targetUserId: "owner", spaceId: "owned", name: "My work" }))).deletion.state, "scheduled");
    const reqId = randomUUID(), hash = "c".repeat(64);
    await assert.rejects(accounts.beginAdmin({ userId: "owner", email: "wrong@example.test", requestId: reqId, receiptHash: hash }), { code: "account_deletion_confirmation" });
    await accounts.beginAdmin({ userId: "owner", email: "owner@example.test", requestId: reqId, receiptHash: hash });
    await accounts.advance("owner", async () => true);
    assert.deepEqual(await accounts.status(reqId, hash), { state: "completed" });
    await run(`INSERT INTO control.auth_users(id,name,email,email_verified,created_at,updated_at) VALUES('owner-reborn','Owner Reborn','owner@example.test',true,now(),now())`);
    assert.equal((await run(`SELECT id FROM control.auth_users WHERE lower(email)='owner@example.test'`))[0].id, "owner-reborn");
  });
});
