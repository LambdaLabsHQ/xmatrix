import assert from "node:assert/strict";
import {
  createAuthorityDatabase,
  PostgresSpaceControlRepository,
  SPACE_DELETION_RESTORE_WINDOW_MS,
  SPACE_PURGE_EXCLUDED_TABLES,
  SPACE_PURGE_STEPS,
} from "../dist/index.js";
import { withPgClient as withClient, withTestSchema } from "./pg-seed.fixture.mjs";
import { connectionString, integration } from "./postgres-database.fixture.mjs";
import { applyTestMigrations } from "./postgres-migration.fixture.mjs";
import { recoveringSpaceControl } from "./response-fault-postgres.fixture.mjs";
import { ALLOW_ALL as POLICY, sha256, withProgram } from "./space-admission-policy-postgres.fixture.mjs";
import { spaceSecretFixture } from "./space-secret-postgres.fixture.mjs";

const code = (expected) => (error) => error.code === expected;

async function withSecretFixture(fn, options) {
  const f = await spaceSecretFixture(options);
  try {
    return await fn(f);
  } finally {
    await f.close();
  }
}

integration("admission policy: admin adopt/withdraw, Run delivery work attribution, Allow approval, and demotion/stop revocation", async () => {
  await withProgram(async (f) => {
    await assert.rejects(f.secret.adoptAdmissionPolicy({
      spaceId: f.ids.space, userId: f.ids.owner, pageId: f.page, libraryName: "Access",
      sourceText: POLICY, sourceSha256: sha256(POLICY),
    }), code("forbidden"));
    await assert.rejects(f.secret.adoptAdmissionPolicy({
      spaceId: f.ids.space, userId: f.ids.admin, pageId: `${f.page}:elsewhere`, libraryName: "Access",
      sourceText: POLICY, sourceSha256: sha256(POLICY),
    }), code("page_not_found"));
    const { policy } = await f.adopt();
    assert.deepEqual({ ...policy, adoptedAt: "" }, {
      pageId: f.page, libraryName: "Access", sourceText: POLICY,
      sourceSha256: sha256(POLICY), adoptedByUserId: f.ids.admin, adoptedAt: "",
    });
    assert.equal((await f.secret.admissionPolicy({ spaceId: f.ids.space, userId: f.ids.admin })).policy.sourceText, POLICY);
    const asMember = await f.secret.admissionPolicy({ spaceId: f.ids.space, userId: f.ids.owner });
    assert.deepEqual([asMember.canAdopt, asMember.policy.sourceText, asMember.policy.sourceSha256], [false, "", sha256(POLICY)]);
    await assert.rejects(f.secret.withdrawAdmissionPolicy({ spaceId: f.ids.space, userId: f.ids.owner }), code("forbidden"));
    assert.deepEqual(await f.secret.withdrawAdmissionPolicy({ spaceId: f.ids.space, userId: f.ids.admin }), { withdrawn: true });
    assert.deepEqual(await f.secret.runAdmission(f.run), {});
    const audit = await f.client.query(
      `SELECT action FROM data.secret_grant_audit WHERE space_id=$1 AND owner_user_id=$2 ORDER BY created_at`,
      [f.ids.space, f.ids.admin],
    );
    assert.deepEqual(audit.rows.map((r) => r.action), ["policy_adopt", "policy_withdraw"]);
  });

  await withProgram(async (f) => {
    await f.adopt();
    const work = async () => (await f.secret.runAdmission(f.run)).work;
    assert.equal(await work(), undefined);
    await f.launchedBy(f.delivery);
    assert.deepEqual(await work(), f.work);
    const first = await f.execution(f.delivery, "running");
    assert.deepEqual(await work(), f.work);
    await f.client.query("UPDATE data.agent_message_executions SET state='completed' WHERE binding_id=$1", [first]);
    await f.execution("chat-message", "running");
    assert.equal(await work(), undefined);
    const again = await f.execution(f.delivery, "accepted");
    assert.deepEqual(await work(), f.work);

    const setReq = (sql, params) => f.client.query(`UPDATE data.norn_requests SET ${sql} WHERE space_id=$1`, [f.ids.space, ...params]);
    const setProg = (sql, params = []) => f.client.query(`UPDATE data.norn_programs SET ${sql} WHERE space_id=$1`, [f.ids.space, ...params]);
    await setReq("instance_id=$2", [`${f.ids.channel}:9`]); assert.equal(await work(), undefined);
    await setReq("instance_id=$2", [f.ids.instance]); assert.deepEqual(await work(), f.work);
    await setReq("instance_id=NULL", []);
    await setProg("channel_id=$2", [`${f.ids.channel}:program`]); assert.deepEqual(await work(), f.work);
    await setProg("channel_id=$2", [f.ids.channel]);
    await setReq("delegator_user_id=$2", [f.ids.admin]); assert.equal(await work(), undefined);
    await setReq("delegator_user_id=NULL", []);
    await setReq("settled_at=now()", []); assert.equal(await work(), undefined);
    await setReq("settled_at=NULL", []);
    await setProg("state='completed'"); assert.equal(await work(), undefined);
    await setProg("state='running',page_id=NULL,page_name=NULL"); assert.equal(await work(), undefined);
    await setProg("page_id=$2,page_name='patrol'", [f.page]); assert.deepEqual(await work(), f.work);
    await setProg("source='run(@claude, \"Something else\")->wait'");
    assert.notEqual((await work()).digest, f.work.digest);
    await f.client.query("UPDATE data.agent_message_executions SET state='completed' WHERE binding_id=$1", [again]);
    assert.equal(await work(), undefined);
  });

  await withProgram(async (f) => {
    await f.secret.put({ spaceId: f.ids.space, userId: f.ids.admin, secretRef: "closed-key", value: "closed-value" });
    await f.adopt();
    await f.execution(f.delivery, "running");
    const admission = await f.secret.runAdmission(f.run);
    assert.deepEqual(admission.work, f.work);
    const admit = (overrides = {}) => f.secret.runAdmit(f.run, {
      secretRef: "closed-key", sourceSha256: admission.policy.sourceSha256, work: admission.work, ...overrides,
    });
    assert.deepEqual(await admit({ sourceSha256: sha256("another text") }), { readable: false });
    assert.deepEqual(await admit({ work: { ...f.work, digest: sha256("edited") } }), { readable: false });
    assert.deepEqual(await admit({ work: undefined }), { readable: false });
    await assert.rejects(f.secret.runRead(f.run, ["closed-key"]), code("secret_approval_required"));
    assert.deepEqual(await admit(), { readable: true });
    assert.deepEqual((await f.secret.runRead(f.run, ["closed-key"])).secrets.map((s) => s.value), ["closed-value"]);
    const approval = await f.client.query("SELECT approved_by_user_id FROM data.run_secret_approvals WHERE run_id=$1", [f.ids.run]);
    assert.deepEqual(approval.rows.map((r) => r.approved_by_user_id), [f.ids.admin]);
    const audit = await f.client.query(
      `SELECT owner_user_id,secret_refs_json FROM data.secret_grant_audit WHERE space_id=$1 AND action='policy_approve'`,
      [f.ids.space],
    );
    assert.deepEqual(audit.rows.map((r) => [r.owner_user_id, JSON.stringify(r.secret_refs_json)]), [[f.ids.admin, '["closed-key"]']]);
    await assert.rejects(admit({ secretRef: "no-such-key" }), code("secret_not_found"));

    // Demotion, withdrawal, and stopped Run invalidate policy admission.
    await f.client.query("UPDATE data.space_members SET role='member' WHERE space_id=$1 AND user_id=$2", [f.ids.space, f.ids.admin]);
    assert.deepEqual(await f.secret.runAdmission(f.run), {});
    assert.deepEqual(await f.secret.runAdmit(f.run, { secretRef: "closed-key", sourceSha256: admission.policy.sourceSha256 }), { readable: false });
    await f.client.query("UPDATE data.space_members SET role='admin' WHERE space_id=$1 AND user_id=$2", [f.ids.space, f.ids.admin]);
    assert.equal((await f.secret.runAdmission(f.run)).policy.sourceSha256, admission.policy.sourceSha256);
    await f.secret.withdrawAdmissionPolicy({ spaceId: f.ids.space, userId: f.ids.admin });
    assert.deepEqual(await f.secret.runAdmit(f.run, { secretRef: "closed-key", sourceSha256: admission.policy.sourceSha256 }), { readable: false });
    await f.adopt();
    await f.client.query("UPDATE data.runs SET status='stopped' WHERE run_id=$1", [f.ids.run]);
    await assert.rejects(f.secret.runAdmission(f.run), code("request_context_unavailable"));
  });
});

integration("Space deletion: table classification, owner delete/restore lifecycle, and exact purge", () => withClient(async (client) => {
  const { rows } = await client.query(`SELECT DISTINCT c.table_schema||'.'||c.table_name AS name
    FROM information_schema.columns c JOIN information_schema.tables t USING (table_schema,table_name)
    WHERE t.table_type='BASE TABLE' AND c.table_schema IN ('data','control')
      AND c.column_name IN ('space_id','channel_id','source_space_id','target_space_id') ORDER BY 1`);
  const classified = new Set([...SPACE_PURGE_STEPS.map((s) => s.table), ...Object.keys(SPACE_PURGE_EXCLUDED_TABLES)]);
  assert.deepEqual(rows.map((r) => r.name).filter((n) => !classified.has(n)), []);
  const { rows: tables } = await client.query(
    `SELECT table_schema||'.'||table_name AS name FROM information_schema.tables WHERE table_type='BASE TABLE' AND table_schema IN ('data','control')`,
  );
  const live = new Set(tables.map((r) => r.name));
  assert.deepEqual([...classified].filter((n) => !live.has(n)), []);

  const repository = new PostgresSpaceControlRepository(createAuthorityDatabase({ connectionString, shardId: "shard-0" }), "shard-0");
  const id = `sd-${crypto.randomUUID()}`;
  const ids = {
    space: `${id}-space`, other: `${id}-other`, owner: `${id}-owner`, member: `${id}-member`,
    general: `${id}-general`, archived: `${id}-archived`, outsider: `${id}-outsider`,
  };
  ids.instance = `${ids.general}:1`;
  ids.run = `${ids.instance}#1`;
  const salt = id.replace(/[^0-9a-f]/gu, "").slice(0, 32).padEnd(32, "0");
  const sha = (ch) => `${ch.repeat(32)}${salt}`;
  ids.restrictedKey = `restricted/${encodeURIComponent(`channel-user:${encodeURIComponent(ids.general)}:${encodeURIComponent(ids.owner)}`)}/objects/${sha("a")}`;
  ids.foreignKey = `restricted/${encodeURIComponent(`channel-user:${encodeURIComponent(`${id}-foreign`)}:${encodeURIComponent(ids.owner)}`)}/objects/${sha("b")}`;
  ids.sharedKey = `objects/${sha("c")}`;

  await client.query(`INSERT INTO control.postgres_shards (shard_id,state,capacity_class,created_at,updated_at)
    VALUES ('shard-0','active','test',now(),now()) ON CONFLICT DO NOTHING`);
  for (const spaceId of [ids.space, ids.other]) {
    await repository.createSpace({
      requestId: `create-${spaceId}`, commandId: `create-${spaceId}`,
      spaceId, ownerUserId: ids.owner, name: "Deletion test", metadata: { joinPolicy: "open" },
    });
  }
  await client.query(`INSERT INTO data.space_members (space_id,user_id,role,version,created_at,updated_at) VALUES ($1,$2,'member',1,now(),now())`, [ids.space, ids.member]);
  await client.query(`INSERT INTO control.user_space_memberships (user_id,space_id,role,membership_version,updated_at) VALUES ($1,$2,'member',1,now())`, [ids.member, ids.space]);
  for (const [channelId, spaceId] of [[ids.general, ids.space], [ids.archived, ids.space], [`${id}-kept`, ids.other]]) {
    await client.query(`INSERT INTO data.channels (channel_id,space_id,name,name_key,mode,search_rank_sequence,version,metadata_json,created_at,updated_at)
      VALUES ($1,$2,$1,$1,'open',$1,1,'{}',now(),now())`, [channelId, spaceId]);
    await client.query(`INSERT INTO control.channel_space_routes (channel_id,space_id,shard_id,placement_epoch,entity_version,state,updated_at)
      VALUES ($1,$2,'shard-0',1,1,'active',now())`, [channelId, spaceId]);
  }
  await client.query(`INSERT INTO data.runs (run_id,owner_user_id,channel_id,status,version,metadata_json,created_at,updated_at)
    VALUES ($1,$2,$3,'running',1,'{"machineId":"machine-1","hostId":"host-1"}',now(),now())`, [ids.run, ids.owner, ids.general]);
  await client.query(`INSERT INTO data.instances (instance_id,run_id,channel_id,channel_instance_id,status,version,created_at,updated_at)
    VALUES ($1,$2,$3,1,'online',1,now(),now())`, [ids.instance, ids.run, ids.general]);
  await client.query(`INSERT INTO data.agent_registrations (owner_user_id,machine_id,harness,version,created_at,updated_at)
    VALUES ($1,'machine-1','codex',1,now(),now())`, [ids.owner]);
  await client.query(`INSERT INTO data.space_agent_registrations (space_id,owner_user_id,machine_id,harness,display_name,configuration_json,version,created_at,updated_at)
    VALUES ($1,$2,'machine-1','codex','Codex','{}',1,now(),now())`, [ids.space, ids.owner]);
  await client.query(`INSERT INTO data.run_agent_registrations (run_id,space_id,owner_user_id,machine_id,harness,actor_user_id,allocation_id,authorization_digest,
    grant_revision,grant_execution_revision,policy_revision,policy_execution_revision,requested_json)
    VALUES ($1,$2,$3,'machine-1','codex',$3,$1,repeat('a',64),1,1,1,1,'{}')`, [ids.run, ids.space, ids.owner]);
  await client.query(`INSERT INTO data.messages (space_id,channel_id,message_id,timeline_sequence,entity_version,author_kind,author_id,
    message_kind,content_hash,payload_kind,payload_ref,sent_at,updated_at,search_rank_sequence,legacy_body,created_at)
    SELECT $1,$2,$3||s,s,1,'user',$4,'message','hash','inline','inline',now(),now(),$3||s,'hello',now()
    FROM generate_series(1,1200) s`, [ids.space, ids.general, `${id}-message-`, ids.owner]);
  for (const [attId, key, hash] of [["restricted", ids.restrictedKey, sha("a")], ["foreign", ids.foreignKey, sha("b")], ["shared", ids.sharedKey, sha("c")]]) {
    await client.query(`INSERT INTO data.message_attachments (space_id,attachment_id,message_id,channel_id,object_key,content_hash,encoded_bytes,mime_type,name,version,created_at,updated_at)
      VALUES ($1,$2,$3,$4,$5,$6,4,'text/plain','note.txt',1,now(),now())`, [ids.space, `${id}-${attId}`, `${id}-message-1`, ids.general, key, hash]);
  }

  const at = new Date().toISOString();
  const scalar = async (text, values) => (await client.query(text, values)).rows[0];
  const remove = (actorUserId, commandId = crypto.randomUUID()) => repository.mutateSpace({
    requestId: commandId, commandId, actorUserId, at, kind: "space_delete", spaceId: ids.space,
  });

  await assert.rejects(remove(ids.member), code("forbidden"));
  const scheduled = await remove(ids.owner, `${id}-delete`);
  assert.equal(scheduled.deletion.state, "scheduled");
  assert.equal(Date.parse(scheduled.deletion.purgeAfter) - Date.parse(at), SPACE_DELETION_RESTORE_WINDOW_MS);
  assert.deepEqual(scheduled.recipientChanges.map((c) => c.userId).sort(), [ids.member, ids.owner].sort());
  assert.equal(scheduled.instancesKilled, 1);
  assert.deepEqual(scheduled.stopTargets.map((t) => t.runId), [ids.run]);
  assert.deepEqual(await remove(ids.owner, `${id}-delete`), scheduled);
  assert.equal((await scalar("SELECT count(*)::int AS n FROM data.space_members WHERE space_id=$1", [ids.space])).n, 0);
  assert.equal((await scalar(`SELECT count(*)::int AS n FROM control.user_space_membership_routes WHERE space_id=$1 AND state='active'`, [ids.space])).n, 0);
  assert.equal((await scalar("SELECT status FROM data.runs WHERE run_id=$1", [ids.run])).status, "stopped");
  await assert.rejects(repository.joinOpenSpace({
    requestId: crypto.randomUUID(), commandId: crypto.randomUUID(), spaceId: ids.space, actorUserId: ids.outsider,
  }), code("space_not_found"));
  const repeated = await remove(ids.owner);
  assert.equal(repeated.reused, true);
  assert.deepEqual(repeated.deletion, scheduled.deletion);
  assert.deepEqual(repeated.recipientChanges, []);
  assert.deepEqual((await repository.listSpaceDeletions({ requestId: "list", ownerUserId: ids.owner })).map((d) => d.spaceId), [ids.space]);
  assert.deepEqual(await repository.purgeSpaceStep({ requestId: "early", spaceId: ids.space, now: at }),
    { status: "restorable", purgeAfter: scheduled.deletion.purgeAfter });

  const restore = (actorUserId) => repository.restoreSpace({
    requestId: crypto.randomUUID(), commandId: crypto.randomUUID(), actorUserId, spaceId: ids.space, at: new Date().toISOString(),
  });
  await assert.rejects(restore(ids.member), code("not_found"));
  const restored = await restore(ids.owner);
  assert.deepEqual(restored.recipientChanges.map((c) => c.change), ["granted", "granted"]);
  assert.deepEqual((await client.query("SELECT user_id,role FROM data.space_members WHERE space_id=$1 ORDER BY role DESC", [ids.space])).rows,
    [{ user_id: ids.owner, role: "owner" }, { user_id: ids.member, role: "member" }]);
  assert.equal((await scalar(`SELECT count(*)::int AS n FROM control.user_space_membership_routes WHERE space_id=$1 AND state='active'`, [ids.space])).n, 2);
  assert.equal((await scalar("SELECT status FROM data.runs WHERE run_id=$1", [ids.run])).status, "stopped");
  await assert.rejects(restore(ids.owner), code("not_found"));

  const again = await remove(ids.owner);
  const due = new Date(Date.parse(again.deletion.purgeAfter) + 1_000).toISOString();
  const deletedKeys = [];
  let step;
  for (let guard = 0; guard < 500; guard++) {
    step = await repository.purgeSpaceStep({ requestId: crypto.randomUUID(), spaceId: ids.space, now: due });
    if (step.status === "objects") {
      deletedKeys.push(...step.objectKeys);
      assert.equal(await repository.recordSpacePurgeObjects({
        requestId: crypto.randomUUID(), spaceId: ids.space, cursor: step.cursor,
        exhausted: step.exhausted, deleted: step.objectKeys.length, now: due,
      }), true);
      if (step.exhausted) {
        await client.query("UPDATE data.space_deletions SET purge_step='rows:data.runs' WHERE space_id=$1", [ids.space]);
      }
      continue;
    }
    if (step.status !== "rows") break;
  }
  assert.equal(step.status, "completed");
  assert.deepEqual(deletedKeys, [ids.restrictedKey]);
  await assert.rejects(restore(ids.owner), code("not_found"));
  const counts = {};
  for (const { table } of SPACE_PURGE_STEPS) {
    const cols = (await client.query(`SELECT column_name FROM information_schema.columns WHERE table_schema||'.'||table_name=$1`, [table])).rows.map((r) => r.column_name);
    const where = [cols.includes("space_id") ? "space_id=$1::text" : null, cols.includes("channel_id") ? "channel_id=ANY($2::text[])" : null].filter(Boolean);
    if (!where.length) continue;
    const { n } = await scalar(`SELECT count(*)::int AS n FROM ${table} WHERE (${where.join(" OR ")}) AND $1::text IS NOT NULL AND $2::text[] IS NOT NULL`,
      [ids.space, [ids.general, ids.archived]]);
    if (n) counts[table] = n;
  }
  assert.deepEqual(counts, {});
  for (const table of ["data.spaces", "data.space_control_heads", "control.space_placement"]) {
    assert.equal((await scalar(`SELECT count(*)::int AS n FROM ${table} WHERE space_id=$1`, [ids.space])).n, 0);
  }
  const audit = await scalar("SELECT state,purged_rows,purged_objects,members_json FROM data.space_deletions WHERE space_id=$1", [ids.space]);
  assert.equal(audit.state, "completed");
  assert.equal(audit.members_json, null);
  assert.ok(Number(audit.purged_rows) > 1_200);
  assert.equal(Number(audit.purged_objects), 1);
  assert.equal((await scalar("SELECT count(*)::int AS n FROM data.channels WHERE space_id=$1", [ids.other])).n, 1);
  assert.equal((await repository.purgeSpaceStep({ requestId: "after", spaceId: ids.space, now: due })).status, "completed");
}));

integration("space.get recovers one lost response as a placed single read and rechecks authority (XMATRIX-HUB-F4)", () => withSecretFixture(async (f) => {
  let fault;
  const { spaces, clients } = recoveringSpaceControl(() => fault);
  const read = (principal) => spaces.getSpace({ requestId: crypto.randomUUID(), spaceId: f.ids.space, principal });
  const admin = { kind: "user", id: f.ids.admin }, member = { kind: "user", id: f.ids.owner }, agent = { kind: "agent", id: f.ids.instance };
  const joinId = `${f.ids.space}:join`, inviteId = `${f.ids.space}:invite`;
  try {
    await f.client.query(`INSERT INTO control.auth_users (id,name,email,email_verified,image,handle,bio,time_zone,profile_version,created_at,updated_at)
      VALUES ($1,'Admin Profile',$2,true,'https://example.test/a.png',$3,'Ops','UTC',3,now(),now())`,
    [f.ids.admin, `${f.ids.admin}@example.test`, `h_${crypto.randomUUID().slice(0, 12)}`]);
    await f.client.query(`INSERT INTO data.space_member_creation_policies (space_id,agent_creation_policy,automation_creation_policy,version,updated_by_user_id,created_at,updated_at)
      VALUES ($1,'admins','members',1,$2,now(),now())`, [f.ids.space, f.ids.admin]);
    await f.client.query(`INSERT INTO data.space_invites (invite_id,token_hash,space_id,role,created_by_user_id,status,accepted_by_user_id,version,max_uses,use_count,requires_approval,created_at,expires_at,accepted_at)
      VALUES ($1,repeat('b',64),$2,'member',$3,'active',NULL,1,NULL,0,true,now(),now()+interval '1 hour',NULL)`, [inviteId, f.ids.space, f.ids.admin]);
    await f.client.query(`INSERT INTO data.space_join_requests (join_request_id,space_id,invite_id,user_id,role,status,email,display_name,avatar_url,decided_by_user_id,version,created_at,decided_at)
      VALUES ($1,$2,$3,$4,'member','pending',NULL,NULL,NULL,NULL,1,now(),NULL),
             ($5,$2,$3,$6,'member','approved',NULL,NULL,NULL,$7,1,now(),now())`,
    [joinId, f.ids.space, inviteId, `${f.ids.space}:req1`, `${joinId}:2`, `${f.ids.space}:req2`, f.ids.admin]);

    const expected = await read(admin);
    assert.equal(expected.id, f.ids.space);
    assert.equal(expected.pendingJoinRequestCount, 1);
    assert.deepEqual(expected.memberPermissions, { agentCreation: "admins", automationCreation: "members" });
    const adminMember = expected.members.find((m) => m.userId === f.ids.admin);
    assert.deepEqual([adminMember?.name, adminMember?.avatarUrl, adminMember?.bio, adminMember?.timeZone, adminMember?.profileVersion],
      ["Admin Profile", "https://example.test/a.png", "Ops", "UTC", 3]);
    assert.equal("pendingJoinRequestCount" in await read(member), false);
    assert.equal("pendingJoinRequestCount" in await read(agent), false);

    const before = clients.length;
    fault = { matches: /FROM data\.spaces s/u, remaining: 1, error: new Error("Query read timeout"), checkouts: [] };
    assert.deepEqual(await read(admin), expected);
    assert.equal(fault.checkouts.length, 1);
    assert.ok(fault.checkouts[0].ended);
    assert.ok(clients.slice(before).every((c) => c.ended && !c.queries.some((sql) => sql.match(/^(BEGIN|COMMIT)/u))));

    fault = { matches: /FROM data\.spaces s/u, remaining: 1, error: new Error("Query read timeout"), checkouts: [],
      beforeThrow: () => f.client.query("UPDATE control.space_placement SET placement_epoch=2 WHERE space_id=$1", [f.ids.space]) };
    await assert.rejects(read(admin), /local Space placement fence is stale/u);

    fault = undefined;
    await f.client.query("UPDATE control.space_placement SET placement_epoch=1 WHERE space_id=$1", [f.ids.space]);
    fault = { matches: /FROM data\.spaces s/u, remaining: 1, error: new Error("Query read timeout"), checkouts: [],
      beforeThrow: () => f.client.query("DELETE FROM data.space_members WHERE space_id=$1 AND user_id=$2", [f.ids.space, f.ids.owner]) };
    await assert.rejects(read(member), { code: "space_not_found" });
    assert.equal(fault.checkouts.length, 1);
  } finally {
    await f.client.query("DELETE FROM data.space_join_requests WHERE space_id=$1", [f.ids.space]);
    await f.client.query("DELETE FROM data.space_invites WHERE space_id=$1", [f.ids.space]);
    await f.client.query("DELETE FROM data.space_member_creation_policies WHERE space_id=$1", [f.ids.space]);
    await f.client.query("DELETE FROM control.auth_users WHERE id=$1", [f.ids.admin]);
  }
}));

integration("descriptions written on registrations become their harness's profile", () => withTestSchema("harness_profile_backfill", async ({ client, rewrite, sql }) => {
  await sql(`CREATE TABLE data.space_agent_registrations (space_id text,machine_id text,harness text,configuration_json jsonb)`);
  const routing = (description) => JSON.stringify({ workspaceReferences: [], routing: { description } });
  await sql(`INSERT INTO data.space_agent_registrations VALUES ('a','m1','codex',$1),('a','m2','codex',$2),
    ('a','m3','codex',$1),('a','m1','claude',$3),('a','m1','gemini','{"workspaceReferences":[]}'),('b','m1','codex',$4)`,
  [routing("Audits code."), routing(" Backend only "), routing("   "), routing("x".repeat(1200))]);
  await applyTestMigrations(client, ["0185_expand_space_harness_profiles.sql"], rewrite);
  assert.deepEqual((await sql(`SELECT space_id,harness,description,revision::int FROM data.space_harness_profiles ORDER BY space_id,harness`)).rows, [
    { space_id: "a", harness: "codex", description: "Audits code.\nBackend only", revision: 1 },
    { space_id: "b", harness: "codex", description: "x".repeat(1000), revision: 1 },
  ]);
}));

integration("Space secrets PG: card status round trips, auto/ask reads, concurrent saves, runAsk, and connection fill", async () => {
  const sessions = [];
  await withSecretFixture(async (f) => {
    const card = { runId: f.ids.run, channelId: f.ids.channel, userId: f.ids.admin };
    const single = { ...card, secretRef: "inventory" };
    const boundedRead = async (read) => {
      sessions.length = 0;
      const status = await read();
      const trips = sessions.reduce((total, s) => total + s.roundTrips, 0);
      assert.ok(trips > 0 && trips <= 2, `expected <=2 round trips, got ${trips}`);
      return status;
    };
    assert.deepEqual(await boundedRead(() => f.secret.requestStatus(single)), { saved: false, readable: false, canApprove: true });
    assert.deepEqual(await boundedRead(() => f.secret.accessStatus({ ...card, secretRefs: ["missing"] })), { secrets: [], canApprove: true });
    const { secret } = await f.secret.put({ spaceId: f.ids.space, userId: f.ids.admin, secretRef: "inventory", value: "test-value" });
    assert.deepEqual(await boundedRead(() => f.secret.requestStatus({ ...single, userId: f.ids.owner })), { saved: true, readable: false, canApprove: false, secret });
    await assert.rejects(f.secret.requestStatus({ ...single, userId: "outsider" }), { code: "forbidden" });
    await assert.rejects(f.secret.accessStatus({ ...card, runId: "other", secretRefs: ["inventory"] }), { code: "run_not_found" });
    await f.secret.approve(single);
    assert.deepEqual(await boundedRead(() => f.secret.requestStatus(single)), { saved: true, readable: true, canApprove: true, secret });

    // Admin connection fill from saved ask secret (audited; member denied).
    await f.secret.put({ spaceId: f.ids.space, userId: f.ids.admin, secretRef: "bing-key", value: "bing-value" });
    assert.equal((await f.secret.adminReadForConnection({ spaceId: f.ids.space, userId: f.ids.admin, providerId: "bingwebmaster", secretRefs: ["bing-key"] })).get("bing-key"), "bing-value");
    await assert.rejects(f.secret.adminReadForConnection({ spaceId: f.ids.space, userId: f.ids.owner, providerId: "bingwebmaster", secretRefs: ["bing-key"] }), code("forbidden"));
    await assert.rejects(f.secret.adminReadForConnection({ spaceId: f.ids.space, userId: f.ids.admin, providerId: "bingwebmaster", secretRefs: ["missing"] }), code("secret_not_found"));
    await assert.rejects(f.secret.adminReadForConnection({ spaceId: f.ids.space, userId: f.ids.admin, providerId: "bingwebmaster", secretRefs: [] }), code("invalid_request"));
    const fillAudit = await f.client.query(`SELECT grant_id,secret_refs_json FROM data.secret_grant_audit WHERE owner_user_id=$1 AND action='connection_fill'`, [f.ids.admin]);
    assert.deepEqual(fillAudit.rows.map((r) => [r.grant_id, r.secret_refs_json]), [[`connection:${f.ids.space}:bingwebmaster`, ["bing-key"]]]);
  }, { sessionObserver: (summary) => sessions.push(summary) });

  await withSecretFixture(async (f) => {
    await f.secret.put({ spaceId: f.ids.space, userId: f.ids.admin, secretRef: "open-key", value: "open-value", envName: "OPEN_KEY", access: "auto" });
    await f.secret.put({ spaceId: f.ids.space, userId: f.ids.admin, secretRef: "closed-key", value: "closed-value" });
    assert.deepEqual((await f.secret.runRead(f.run)).secrets, [{ secretRef: "open-key", envName: "OPEN_KEY", value: "open-value" }]);
    await assert.rejects(f.secret.runRead(f.run, ["closed-key"]), code("secret_approval_required"));
    await assert.rejects(f.secret.approve({ userId: f.ids.owner, runId: f.ids.run, channelId: f.ids.channel, secretRef: "closed-key" }), code("forbidden"));
    assert.equal((await f.secret.approve({ userId: f.ids.admin, runId: f.ids.run, channelId: f.ids.channel, secretRef: "closed-key" })).readable, true);
    assert.deepEqual((await f.secret.runRead(f.run, ["closed-key"])).secrets.map((s) => s.value), ["closed-value"]);
    const stored = await f.client.query("SELECT encrypted_value_json FROM data.space_secrets WHERE space_id=$1", [f.ids.space]);
    assert.doesNotMatch(JSON.stringify(stored.rows), /open-value|closed-value/u);
    const readAudit = await f.client.query(`SELECT secret_refs_json FROM data.secret_grant_audit WHERE owner_user_id=$1 AND action='space_read'`, [f.ids.owner]);
    assert.ok(readAudit.rows.some((r) => JSON.stringify(r.secret_refs_json) === '["closed-key"]'));

    // Concurrent Agent saves leave one ask secret approved for the saving Run.
    const saves = await Promise.allSettled(Array.from({ length: 6 }, (_, i) =>
      f.secret.runCreate(f.run, { secretRef: "agent-created", value: `value-${i}`, envName: "API_KEY" })));
    assert.equal(saves.filter((r) => r.status === "fulfilled").length, 1);
    for (const r of saves.filter((c) => c.status === "rejected")) assert.equal(r.reason.code, "secret_already_exists", r.reason.stack);
    assert.equal((await f.client.query("SELECT access FROM data.space_secrets WHERE space_id=$1 AND secret_ref='agent-created'", [f.ids.space])).rows[0].access, "ask");
    assert.equal((await f.secret.runRead(f.run, ["agent-created"])).secrets.length, 1);

    // runAsk requires admin owner, tightens auto -> ask idempotently, and audits.
    await assert.rejects(f.secret.runAsk(f.run, "open-key"), code("forbidden"));
    await f.client.query("UPDATE data.space_members SET role='admin' WHERE space_id=$1 AND user_id=$2", [f.ids.space, f.ids.owner]);
    await assert.rejects(f.secret.runAsk(f.run, "absent-key"), code("secret_not_found"));
    assert.equal((await f.secret.runAsk(f.run, "open-key")).secret.access, "ask");
    assert.equal((await f.secret.runAsk(f.run, "open-key")).secret.access, "ask");
    await assert.rejects(f.secret.runRead(f.run, ["open-key"]), code("secret_approval_required"));
    await assert.rejects(f.secret.runCreate(f.run, { secretRef: "open-key", value: "other", access: "auto" }), code("secret_already_exists"));
    const [openRow] = (await f.client.query("SELECT access,version FROM data.space_secrets WHERE space_id=$1 AND secret_ref='open-key'", [f.ids.space])).rows;
    assert.deepEqual([openRow.access, Number(openRow.version)], ["ask", 2]);
    const askAudit = await f.client.query(`SELECT grant_id,secret_refs_json FROM data.secret_grant_audit WHERE owner_user_id=$1 AND action='space_ask'`, [f.ids.owner]);
    assert.deepEqual(askAudit.rows[0], { grant_id: `run:${f.ids.run}`, secret_refs_json: ["open-key"] });

    // Demoted owner / stopped Run fail closed.
    await f.client.query("UPDATE data.space_members SET role='participant' WHERE space_id=$1 AND user_id=$2", [f.ids.space, f.ids.owner]);
    await assert.rejects(f.secret.runRead(f.run, ["closed-key"]), (e) => e.status >= 400);
    await f.client.query("UPDATE data.space_members SET role='member' WHERE space_id=$1 AND user_id=$2", [f.ids.space, f.ids.owner]);
    await f.client.query("UPDATE data.runs SET status='stopped' WHERE run_id=$1", [f.ids.run]);
    await assert.rejects(f.secret.runRead(f.run), code("request_context_unavailable"));
  });
});

integration("Space secrets PG: >128 pagination, bulk size cap, cross-Space isolation, and lock-free reads (XMATRIX-HUB-6B)", async () => {
  await withSecretFixture(async (f) => {
    for (let i = 0; i < 128; i++) {
      await f.secret.put({ spaceId: f.ids.space, userId: f.ids.admin, secretRef: `key-${String(i).padStart(3, "0")}`, value: `value-${i}`, access: "auto" });
    }
    await f.secret.runCreate(f.run, { secretRef: "last-key", value: "last-value" });
    assert.equal((await f.secret.list({ spaceId: f.ids.space, userId: f.ids.owner })).secrets.length, 129);
    const runList = await f.secret.runList(f.run);
    assert.equal(runList.secrets.length, 129);
    assert.deepEqual(runList.secrets.at(-1), { secretRef: "last-key", envName: "LAST_KEY", access: "ask", readable: true });
    const read = await f.secret.runRead(f.run);
    assert.equal(read.secrets.length, 129);
    assert.deepEqual(read.secrets.at(-1), { secretRef: "last-key", envName: "LAST_KEY", value: "last-value" });
    assert.deepEqual((await f.secret.requestStatus({ userId: f.ids.admin, runId: f.ids.run, channelId: f.ids.channel, secretRef: "last-key" })).readable, true);
    await f.secret.put({ spaceId: f.ids.space, userId: f.ids.admin, secretRef: "last-closed", value: "closed-value" });
    await assert.rejects(f.secret.runRead(f.run, ["last-closed"]), code("secret_approval_required"));
    await f.secret.approve({ userId: f.ids.admin, runId: f.ids.run, channelId: f.ids.channel, secretRef: "last-closed" });
    assert.equal((await f.secret.runRead(f.run, ["last-closed"])).secrets[0].value, "closed-value");
    const access = await f.secret.accessStatus({ userId: f.ids.admin, runId: f.ids.run, channelId: f.ids.channel, secretRefs: ["last-key", "last-closed"] });
    assert.deepEqual(access.secrets.map((s) => s.secretRef), ["last-closed", "last-key"]);
  });

  await withSecretFixture(async (f) => {
    const value = "x".repeat(64 * 1024);
    for (let i = 0; i < 96; i++) {
      await f.secret.put({ spaceId: f.ids.space, userId: f.ids.admin, secretRef: `large-${String(i).padStart(3, "0")}`, value, access: "auto" });
    }
    assert.equal((await f.secret.list({ spaceId: f.ids.space, userId: f.ids.owner })).secrets.length, 96);
    assert.equal((await f.secret.runList(f.run)).secrets.length, 96);
    await assert.rejects(f.secret.runRead(f.run), (e) => e.code === "secret_response_too_large" && e.status === 413);
    assert.equal((await f.client.query(`SELECT 1 FROM data.secret_grant_audit WHERE owner_user_id=$1 AND action='space_read'`, [f.ids.owner])).rows.length, 0);
    assert.deepEqual((await f.secret.runRead(f.run, ["large-095"])).secrets, [{ secretRef: "large-095", envName: "LARGE_095", value }]);
  });

  const a = await spaceSecretFixture(), b = await spaceSecretFixture();
  try {
    await b.client.query(`INSERT INTO data.space_members(space_id,user_id,role,version,created_at,updated_at) VALUES ($1,$2,'admin',1,now(),now())`, [b.ids.space, a.ids.owner]);
    for (const [fx, value] of [[a, "space-a-value"], [b, "space-b-value"]]) {
      await fx.secret.put({ spaceId: fx.ids.space, userId: fx.ids.admin, secretRef: "shared-alias", value, access: "ask" });
    }
    await a.secret.approve({ userId: a.ids.admin, runId: a.ids.run, channelId: a.ids.channel, secretRef: "shared-alias" });
    assert.equal((await a.secret.runRead(a.run, ["shared-alias"])).secrets[0].value, "space-a-value");
    await assert.rejects(b.secret.runRead(b.run, ["shared-alias"]), code("secret_approval_required"));
    for (const read of [
      () => a.secret.runRead({ ...a.run, spaceId: b.ids.space }, ["shared-alias"]),
      () => a.secret.runList({ ...a.run, spaceId: b.ids.space }),
      () => b.secret.approve({ userId: b.ids.admin, runId: a.ids.run, channelId: b.ids.channel, secretRef: "shared-alias" }),
    ]) await assert.rejects(read(), (e) => e.status >= 400);
    await b.secret.put({ spaceId: b.ids.space, userId: b.ids.admin, secretRef: "shared-alias", access: "auto" });
    assert.equal((await b.secret.runRead(b.run, ["shared-alias"])).secrets[0].value, "space-b-value");
    const envelope = (await a.client.query(`SELECT encrypted_value_json FROM data.space_secrets WHERE space_id=$1 AND secret_ref='shared-alias'`, [a.ids.space])).rows[0].encrypted_value_json;
    await b.client.query(`UPDATE data.space_secrets SET encrypted_value_json=$2::jsonb WHERE space_id=$1 AND secret_ref='shared-alias'`, [b.ids.space, JSON.stringify(envelope)]);
    await assert.rejects(b.secret.runRead(b.run, ["shared-alias"]), code("secret_authority_corrupt"));
  } finally { await a.close(); await b.close(); }

  await withSecretFixture(async (f) => {
    await withClient(async (launch) => {
      await f.secret.put({ spaceId: f.ids.space, userId: f.ids.admin, secretRef: "open-key", value: "open-value", envName: "OPEN_KEY", access: "auto" });
      await launch.query("BEGIN");
      try {
        await launch.query("SELECT 1 FROM data.channels WHERE channel_id=$1 FOR UPDATE", [f.ids.channel]);
        await launch.query("SELECT 1 FROM data.runs WHERE run_id=$1 FOR UPDATE", [f.ids.run]);
        await launch.query("SELECT 1 FROM data.instances WHERE instance_id=$1 FOR UPDATE", [f.ids.instance]);
        const started = Date.now();
        assert.deepEqual((await f.secret.runRead(f.run, ["open-key"])).secrets.map((s) => s.value), ["open-value"]);
        assert.deepEqual((await f.secret.runList(f.run)).secrets.map((s) => s.secretRef), ["open-key"]);
        assert.ok(Date.now() - started < 1_500);
        await assert.rejects(f.secret.runCreate(f.run, { secretRef: "agent-created", value: "v", envName: "API_KEY" }),
          (e) => Boolean(String(e?.message ?? "").match(/lock timeout/u)) || e?.code === "55P03" || Boolean(String(e?.cause?.message ?? "").match(/lock timeout/u)));
      } finally { await launch.query("ROLLBACK").catch(() => {}); }
    });
  });
});
