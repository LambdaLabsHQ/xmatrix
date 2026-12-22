import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { Client } from "pg";

import {
  createAuthorityDatabase,
  NORN_AUTHORITY_LEFT_SPACE,
  NORN_CHANNEL_DUE_SQL,
  PostgresNornProgramRepository,
  PostgresSpaceControlRepository,
  readAgentFaces,
  readUserFaces,
} from "../dist/index.js";
import { PostgresCrossSpaceReadRepository } from "../dist/cross-space-read-control.js";
import { listRetirableCompletedPageNorns, markNornProgramsRetiredFromPage } from "../dist/norn-programs.js";
import { PostgresPageRepository } from "../dist/page-control.js";
import { PostgresSupportHandoffRepository } from "../dist/support-handoff-control.js";
import { supportAccessNoteBody } from "../dist/support-handoff-grants.js";
import {
  connectionString,
  explainPlanNodes,
  integration,
  integrationAuthority,
  isolatedPostgres,
  postgresDatabase as database,
} from "./postgres-database.fixture.mjs";
import { registeredRunRows } from "./registered-run.fixture.mjs";
import { withProgram } from "./space-admission-policy-postgres.fixture.mjs";

const code = (expected) => (err) => err.code === expected;
const refusal = (expected, message) => (err) => {
  assert.deepEqual([err.code, err.status, err.message], [expected, 403, message]);
  return true;
};
const utcMinute = (at) => new Date(at).toISOString().slice(0, 16).replace("T", " ");
const proofOf = (ids, executionKey = "execution-1") => ({
  agentId: ids.instance, runId: ids.run, instanceId: ids.instance, executionKey, channelId: ids.source, spaceId: ids.home,
});

async function seedCrossSpace(client, id) {
  const ids = {
    home: `${id}-home`, target: `${id}-target`, owner: `${id}-owner`, teammate: `${id}-teammate`,
    source: `${id}-source`, debug: `${id}-debug`, thread: `${id}-thread`, secret: `${id}-secret`,
    sibling: `${id}-sibling`, agent: `${id}-agent`, customer: `${id}-customer`, mine: `${id}-mine`,
    viewer: `${id}-viewer`, admin: `${id}-admin`, supportRuns: [],
  };
  ids.instance = `${ids.source}:1`;
  ids.run = `${ids.instance}#1`;
  await client.query(`INSERT INTO control.postgres_shards (shard_id,state,capacity_class,created_at,updated_at)
    VALUES ('shard-0','active','test',now(),now()) ON CONFLICT DO NOTHING`);
  for (const spaceId of [ids.home, ids.target]) {
    await client.query(`INSERT INTO control.space_placement (space_id,shard_id,placement_epoch,state,target_shard_id,plan_class,created_at,updated_at)
      VALUES ($1,'shard-0',1,'active',NULL,'test',now(),now())`, [spaceId]);
    await client.query(`INSERT INTO data.spaces (space_id,owner_user_id,name,search_rank_sequence,version,metadata_json,created_at,updated_at)
      VALUES ($1,$2,'Cross-Space read test',$1,1,'{}',now(),now())`, [spaceId, ids.owner]);
  }
  for (const [spaceId, userId, role] of [
    [ids.home, ids.owner, "owner"], [ids.home, ids.teammate, "member"], [ids.home, ids.viewer, "viewer"],
    [ids.target, ids.owner, "member"], [ids.target, ids.admin, "admin"], [ids.target, ids.customer, "member"],
  ]) {
    await client.query(`INSERT INTO data.space_members (space_id,user_id,role,version,created_at,updated_at)
      VALUES ($1,$2,$3,1,now(),now())`, [spaceId, userId, role]);
  }
  for (const [channelId, spaceId, mode, metadata] of [
    [ids.source, ids.home, "open", {}],
    [ids.debug, ids.target, "open", {}],
    [ids.thread, ids.target, "open", { kind: "thread", threadRootChannelId: ids.debug, threadRootMessageId: "root" }],
    [ids.sibling, ids.target, "open", {}],
    [ids.mine, ids.target, "open", { xmatrixCreatedByUserId: ids.customer }],
    [ids.secret, ids.target, "closed", {}],
  ]) {
    await client.query(`INSERT INTO data.channels (channel_id,space_id,name,name_key,mode,search_rank_sequence,version,metadata_json,created_at,updated_at)
      VALUES ($1,$2,$1,$1,$3,$1,1,$4::jsonb,now(),now())`, [channelId, spaceId, mode, JSON.stringify(metadata)]);
    await client.query(`INSERT INTO control.channel_space_routes (channel_id,space_id,shard_id,placement_epoch,entity_version,state,updated_at)
      VALUES ($1,$2,'shard-0',1,1,'active',now())`, [channelId, spaceId]);
  }
  await client.query(`INSERT INTO data.runs (run_id,owner_user_id,channel_id,status,version,metadata_json,created_at,updated_at)
    VALUES ($1,$2,$3,'running',1,'{"executionKey":"execution-1"}',now(),now())`, [ids.run, ids.owner, ids.source]);
  await client.query(`INSERT INTO data.instances (instance_id,run_id,channel_id,channel_instance_id,status,version,created_at,updated_at)
    VALUES ($1,$2,$3,1,'online',1,now(),now())`, [ids.instance, ids.run, ids.source]);
  await client.query(`INSERT INTO control.entity_space_routes (entity_kind,entity_id,space_id,shard_id,placement_epoch,entity_version,route_version,state,updated_at)
    VALUES ('run',$1,$2,'shard-0',1,1,1,'active',now())`, [ids.run, ids.home]);
  return ids;
}

async function supportRun(client, ids, channelId) {
  const instanceId = `${channelId}:1`;
  const runId = `${instanceId}#1`;
  await client.query(`INSERT INTO data.runs (run_id,owner_user_id,channel_id,status,version,metadata_json,created_at,updated_at)
    VALUES ($1,$2,$3,'running',1,'{"executionKey":"support-1"}',now(),now())`, [runId, ids.owner, channelId]);
  await client.query(`INSERT INTO data.instances (instance_id,run_id,channel_id,channel_instance_id,status,version,created_at,updated_at)
    VALUES ($1,$2,$3,1,'online',1,now(),now())`, [instanceId, runId, channelId]);
  await client.query(`INSERT INTO control.entity_space_routes (entity_kind,entity_id,space_id,shard_id,placement_epoch,entity_version,route_version,state,updated_at)
    VALUES ('run',$1,$2,'shard-0',1,1,1,'active',now())`, [runId, ids.home]);
  ids.supportRuns.push(runId);
  return { agentId: instanceId, runId, instanceId, executionKey: "support-1", channelId, spaceId: ids.home };
}

async function withCrossSpaceFixture(body) {
  assert.ok(connectionString, "XMATRIX_TEST_POSTGRES_URL is required");
  const client = new Client({ connectionString });
  await client.connect();
  const ids = await seedCrossSpace(client, `csr-${randomUUID()}`);
  const real = database(client);
  const wrapDb = (target) => ({
    ...target,
    openSession: () => {
      const s = target.openSession();
      return { ...wrapDb(s), close: () => s.close() };
    },
    transaction: (ctx, cb) => target.transaction(ctx, (tx) => cb({
      query: async (q) => registeredRunRows(q, { runId: ids.run, spaceId: ids.home, ownerUserId: ids.owner }) ?? tx.query(q),
    })),
  });
  const db = wrapDb(real);
  try {
    return await body({ client, ids, database: db, repository: new PostgresCrossSpaceReadRepository(db), proof: proofOf(ids) });
  } finally {
    for (const runId of ids.supportRuns) {
      await client.query("DELETE FROM control.entity_space_routes WHERE entity_id=$1", [runId]).catch(() => {});
      await client.query("DELETE FROM data.instances WHERE run_id=$1", [runId]).catch(() => {});
      await client.query("DELETE FROM data.runs WHERE run_id=$1", [runId]).catch(() => {});
    }
    await client.query("DELETE FROM data.cross_space_read_grants WHERE space_id=$1 OR run_id=$2", [ids.target, ids.run]).catch(() => {});
    await client.query("DELETE FROM data.cross_space_read_notices WHERE space_id=$1", [ids.home]).catch(() => {});
    await client.query("DELETE FROM control.entity_space_routes WHERE entity_id=$1", [ids.run]).catch(() => {});
    await client.query("DELETE FROM data.instances WHERE run_id=$1", [ids.run]).catch(() => {});
    await client.query("DELETE FROM data.runs WHERE run_id=$1 OR channel_id=$2", [ids.run, ids.mine]).catch(() => {});
    await client.query("DELETE FROM control.channel_space_routes WHERE space_id=ANY($1)", [[ids.home, ids.target]]).catch(() => {});
    for (const table of ["channels", "space_members", "spaces"]) {
      await client.query(`DELETE FROM data.${table} WHERE space_id=ANY($1)`, [[ids.home, ids.target]]).catch(() => {});
    }
    await client.query("DELETE FROM control.space_placement WHERE space_id=ANY($1)", [[ids.home, ids.target]]).catch(() => {});
    await client.end();
  }
}

integration("cross-space read grants enforce owner approval, narrowing, denial, execution key binding, and placed single_read pendingForChannel", async () => {
  await withCrossSpaceFixture(async ({ client, ids, repository, proof }) => {
    const read = (channelId) => repository.authorizeRead({ requestId: randomUUID(), proof, channelId });
    assert.equal(await read(ids.source), null);
    await assert.rejects(read(ids.debug), code("cross_space_read_grant_required"));
    await assert.rejects(repository.request({ requestId: randomUUID(), proof, channelId: ids.secret, scope: "channel" }), code("channel_not_found"));
    await assert.rejects(repository.request({ requestId: randomUUID(), proof, channelId: ids.source, scope: "channel" }), code("same_space"));

    // Request, dedupe, pendingForChannel (both wrapped and live PgAuthorityDatabase), teammate/widening refusals.
    const { grant, created } = await repository.request({ requestId: randomUUID(), proof, channelId: ids.debug, scope: "channel", reason: "debug a launch" });
    assert.deepEqual([created, grant.status, grant.ownerUserId], [true, "pending", ids.owner]);
    const again = await repository.request({ requestId: randomUUID(), proof, channelId: ids.debug, scope: "channel" });
    assert.deepEqual([again.created, again.grant.id], [false, grant.id]);
    await assert.rejects(read(ids.debug), code("cross_space_read_grant_required"));

    const waiting = (viewer) => repository.pendingForChannel({ requestId: randomUUID(), channelId: ids.source, viewerUserId: viewer });
    assert.deepEqual((await waiting(ids.owner)).map((p) => p.id), [grant.id]);
    assert.deepEqual(await waiting(ids.teammate), []);
    const live = new PostgresCrossSpaceReadRepository(integrationAuthority());
    assert.deepEqual((await live.pendingForChannel({ requestId: randomUUID(), channelId: ids.source, viewerUserId: ids.owner })).map((i) => i.id), [grant.id]);
    await assert.rejects(() => live.pendingForChannel({ requestId: randomUUID(), channelId: ids.secret, viewerUserId: ids.owner }), code("channel_not_found"));

    await assert.rejects(repository.decide({ requestId: randomUUID(), spaceId: ids.target, grantId: grant.id, ownerUserId: ids.teammate, action: "approve" }), code("grant_not_found"));
    await assert.rejects(repository.decide({ requestId: randomUUID(), spaceId: ids.target, grantId: grant.id, ownerUserId: ids.owner, action: "approve", scope: "space" }), code("scope_widening_forbidden"));
    const approved = await repository.decide({ requestId: randomUUID(), spaceId: ids.target, grantId: grant.id, ownerUserId: ids.owner, action: "approve" });
    assert.equal(approved.status, "approved");
    assert.deepEqual(await waiting(ids.owner), []);
    assert.ok(Date.parse(approved.expiresAt) - Date.now() <= 24 * 60 * 60_000);

    // Channel grant covers thread, excludes sibling/space, increments readCount, respects executionKey & revocation.
    assert.deepEqual(await read(ids.debug), { ownerUserId: ids.owner, spaceId: ids.target, grantId: grant.id });
    assert.equal((await read(ids.thread)).grantId, grant.id);
    await assert.rejects(read(ids.sibling), code("cross_space_read_grant_required"));
    await assert.rejects(repository.authorizeRead({ requestId: randomUUID(), proof, spaceId: ids.target }), code("cross_space_read_grant_required"));
    assert.equal((await repository.read({ requestId: randomUUID(), spaceId: ids.target, grantId: grant.id, principal: { kind: "user", id: ids.owner } })).readCount, 2);
    assert.equal((await repository.read({ requestId: randomUUID(), spaceId: ids.target, grantId: grant.id, principal: { kind: "agent", proof } })).status, "approved");
    await assert.rejects(repository.read({ requestId: randomUUID(), spaceId: ids.target, grantId: grant.id, principal: { kind: "user", id: ids.teammate } }), code("grant_not_found"));

    await assert.rejects(repository.authorizeRead({ requestId: randomUUID(), proof: proofOf(ids, "execution-2"), channelId: ids.debug }), code("agent_run_forbidden"));
    await client.query("UPDATE data.runs SET metadata_json='{\"executionKey\":\"execution-2\"}' WHERE run_id=$1", [ids.run]);
    await assert.rejects(repository.authorizeRead({ requestId: randomUUID(), proof: proofOf(ids, "execution-2"), channelId: ids.debug }), code("cross_space_read_grant_required"));
    await client.query("UPDATE data.runs SET metadata_json='{\"executionKey\":\"execution-1\"}' WHERE run_id=$1", [ids.run]);

    await repository.decide({ requestId: randomUUID(), spaceId: ids.target, grantId: grant.id, ownerUserId: ids.owner, action: "revoke" });
    await assert.rejects(read(ids.debug), code("cross_space_read_grant_required"));

    // Narrowing a Space request to Channel, and denying a pending request.
    const narrowReq = await repository.request({ requestId: randomUUID(), proof, channelId: ids.debug, scope: "space" });
    assert.equal((await repository.decide({ requestId: randomUUID(), spaceId: ids.target, grantId: narrowReq.grant.id, ownerUserId: ids.owner, action: "approve", scope: "channel" })).scope, "channel");
    await assert.rejects(read(ids.sibling), code("cross_space_read_grant_required"));
    const deniedReq = await repository.request({ requestId: randomUUID(), proof, channelId: ids.sibling, scope: "channel" });
    assert.equal((await repository.decide({ requestId: randomUUID(), spaceId: ids.target, grantId: deniedReq.grant.id, ownerUserId: ids.owner, action: "deny" })).status, "denied");
    await assert.rejects(repository.decide({ requestId: randomUUID(), spaceId: ids.target, grantId: deniedReq.grant.id, ownerUserId: ids.owner, action: "approve" }), code("grant_not_pending"));

    // Approved Space grant covers sibling, excludes closed channel, ends when Run finishes.
    const spaceReq = await repository.request({ requestId: randomUUID(), proof, channelId: ids.debug, scope: "space" });
    await repository.decide({ requestId: randomUUID(), spaceId: ids.target, grantId: spaceReq.grant.id, ownerUserId: ids.owner, action: "approve" });
    assert.equal((await read(ids.sibling)).grantId, spaceReq.grant.id);
    assert.equal((await repository.authorizeRead({ requestId: randomUUID(), proof, spaceId: ids.target })).ownerUserId, ids.owner);
    await assert.rejects(read(ids.secret), code("channel_not_found"));
    await client.query("UPDATE data.runs SET status='finished' WHERE run_id=$1", [ids.run]);
    await assert.rejects(read(ids.sibling), code("agent_run_forbidden"));
  });
});

integration("support handoffs enforce ticked parts, access notes, withdrawal/expiry notices, diagnostics allowlist, and log erasure", async () => {
  await withCrossSpaceFixture(async ({ client, ids, database: db }) => {
    const repository = new PostgresSupportHandoffRepository(db);
    const supportMember = { kind: "user", id: ids.owner };
    const handOff = (userId, parts, extra = {}) => repository.handOff({
      requestId: randomUUID(), userId, channelId: ids.mine, supportSpaceId: ids.home, line: "help", parts, ...extra,
    });
    const supportRead = (grantId, part, reader = supportMember) => repository.authorizeHandoffRead({
      requestId: randomUUID(), spaceId: ids.target, grantId, reader, part,
    });
    const runRead = (proof, part = "messages", channelId = ids.mine) => repository.authorizeRead({
      requestId: randomUUID(), proof, channelId, part,
    });

    await assert.rejects(runRead({ ...proofOf(ids), channelId: ids.source }), refusal("cross_space_read_grant_required",
      "This Run has no approved grant to read outside its own Space; ask its owner with `xmatrix access request <channel>`"));
    await assert.rejects(handOff(`${ids.customer}-stranger`, []), code("channel_not_found"));
    await client.query("INSERT INTO data.space_members (space_id,user_id,role,version,created_at,updated_at) VALUES ($1,$2,'member',1,now(),now())", [ids.target, ids.teammate]);
    await assert.rejects(handOff(ids.teammate, ["messages"]), code("support_handoff_forbidden"));

    // Messages handoff, hourly access-note rollups, reader scoping, alongside context, withdrawal & expiry wording.
    const { handoff, supportOwnerUserId } = await handOff(ids.customer, ["messages"]);
    assert.deepEqual([supportOwnerUserId, handoff.status, handoff.parts, handoff.ownerUserId, handoff.supportSpaceId],
      [ids.owner, "approved", ["messages"], ids.customer, ids.home]);
    assert.equal((Date.parse(handoff.expiresAt) - Date.parse(handoff.requestedAt)) / 86_400_000, 14);

    const first = await supportRead(handoff.id, "messages");
    const second = await supportRead(handoff.id, "messages");
    assert.deepEqual([first.accessNote.reads, second.accessNote.reads, second.accessNote.notedAt], [1, 2, first.accessNote.notedAt]);
    await assert.rejects(supportRead(handoff.id, "diagnostics"), code("support_handoff_part_not_shared"));
    await assert.rejects(supportRead(handoff.id, "logs"), code("support_handoff_part_not_shared"));
    for (const reader of [{ kind: "user", id: ids.customer }, { kind: "user", id: ids.viewer }, { kind: "user", id: `${ids.owner}-stranger` }]) {
      await assert.rejects(supportRead(handoff.id, "messages", reader), code("support_handoff_not_found"));
    }

    const working = await supportRun(client, ids, handoff.supportChannelId);
    const { accessNote, ...asPerson } = await runRead(working);
    assert.deepEqual(asPerson, { ownerUserId: ids.customer, spaceId: ids.target, grantId: handoff.id });
    assert.equal(accessNote.reads, 3);
    assert.equal(supportAccessNoteBody(accessNote), `xMatrix support read this conversation 3 times (latest ${accessNote.latestAt.slice(11, 16)} UTC).`);
    const context = () => repository.authorizeRead({ requestId: randomUUID(), proof: working, channelId: ids.mine, part: "messages", alongside: true });
    assert.deepEqual(await context(), { ownerUserId: ids.customer, spaceId: ids.target, grantId: handoff.id });
    const counted = (await client.query("SELECT read_count,access_note_reads FROM data.cross_space_read_grants WHERE grant_id=$1", [handoff.id])).rows[0];
    assert.deepEqual([Number(counted.read_count), counted.access_note_reads], [3, 3]);
    await assert.rejects(repository.authorizeRead({ requestId: randomUUID(), proof: working, channelId: ids.mine }), code("cross_space_read_grant_required"));
    await assert.rejects(runRead(working, "messages", ids.sibling), code("cross_space_read_grant_required"));

    // Next hour rolls a fresh note.
    await client.query("UPDATE data.cross_space_read_grants SET access_noted_at=access_noted_at-interval '61 minutes' WHERE grant_id=$1", [handoff.id]);
    const nextHour = (await supportRead(handoff.id, "messages")).accessNote;
    assert.notEqual(nextHour.notedAt, first.accessNote.notedAt);
    assert.equal(supportAccessNoteBody(nextHour), `xMatrix support read this conversation (${nextHour.latestAt.slice(0, 16).replace("T", " ")} UTC).`);

    // Revoke & renewed expiry wording.
    await assert.rejects(repository.revokeHandoff({ requestId: randomUUID(), spaceId: ids.target, grantId: handoff.id, userId: ids.teammate }), code("support_handoff_not_found"));
    assert.equal((await repository.revokeHandoff({ requestId: randomUUID(), spaceId: ids.target, grantId: handoff.id, userId: ids.customer })).status, "revoked");
    await assert.rejects(supportRead(handoff.id, "messages"), code("support_handoff_ended"));
    const decidedAt = (await client.query("SELECT decided_at FROM data.cross_space_read_grants WHERE grant_id=$1", [handoff.id])).rows[0].decided_at;
    const withdrawn = `The customer withdrew this support handoff on ${utcMinute(decidedAt)} UTC; you can no longer read the conversation. Reply in this support conversation; the customer can hand it over again.`;
    await assert.rejects(runRead(working), refusal("support_handoff_ended", withdrawn));
    await assert.rejects(context(), refusal("support_handoff_ended", withdrawn));
    await assert.rejects(runRead(working, "messages", ids.sibling), code("cross_space_read_grant_required"));
    await assert.rejects(repository.authorizeHandoffReply({ requestId: randomUUID(), spaceId: ids.target, grantId: handoff.id, reader: supportMember }), code("support_handoff_ended"));

    const renewed = await handOff(ids.customer, ["messages"]);
    const renewedRun = await supportRun(client, ids, renewed.handoff.supportChannelId);
    assert.equal((await runRead(renewedRun)).grantId, renewed.handoff.id);
    const lapsedAt = new Date(Date.now() - 60_000);
    await client.query("UPDATE data.cross_space_read_grants SET expires_at=$2 WHERE grant_id=$1", [renewed.handoff.id, lapsedAt.toISOString()]);
    await assert.rejects(runRead(renewedRun), refusal("support_handoff_ended",
      `This support handoff expired on ${utcMinute(lapsedAt)} UTC; you can no longer read the conversation. Reply in this support conversation; the customer can hand it over again.`));

    // Diagnostics allowlist, logs validation, expiry & admin revoke log erasure.
    await client.query(`INSERT INTO data.runs (run_id,owner_user_id,channel_id,status,version,metadata_json,created_at,updated_at)
      VALUES ($1,$2,$3,'failed',1,'{"executionKey":"secret-key","prompt":"private words"}',now(),now())`, [`${ids.mine}:1#1`, ids.customer, ids.mine]);
    await assert.rejects(handOff(ids.customer, ["logs"]), code("invalid_request"));
    await assert.rejects(repository.handOff({ requestId: randomUUID(), userId: ids.customer, channelId: ids.mine, supportSpaceId: ids.target, line: "same", parts: [] }), code("same_space"));
    const diagHandoff = (await handOff(ids.customer, ["diagnostics", "logs"], { logExcerpt: "error: spawn failed at ~/…" })).handoff;
    const { diagnostics } = await supportRead(diagHandoff.id, "diagnostics");
    assert.deepEqual([diagnostics.length, Object.keys(diagnostics[0]).sort(), diagnostics[0].status], [1, ["createdAt", "kind", "status"], "failed"]);
    assert.equal((await supportRead(diagHandoff.id, "logs")).logExcerpt, "error: spawn failed at ~/…");
    await assert.rejects(supportRead(diagHandoff.id, "messages"), code("support_handoff_part_not_shared"));

    await client.query("UPDATE data.cross_space_read_grants SET expires_at=now()-interval '1 second' WHERE grant_id=$1", [diagHandoff.id]);
    await assert.rejects(supportRead(diagHandoff.id, "logs"), code("support_handoff_ended"));
    assert.equal((await repository.readHandoff({ requestId: randomUUID(), spaceId: ids.target, grantId: diagHandoff.id, viewer: { kind: "user", id: ids.customer } })).status, "expired");
    const secondDiag = (await handOff(ids.customer, ["logs"], { logExcerpt: "tail" })).handoff;
    assert.deepEqual({ ...(await client.query("SELECT status,log_excerpt FROM data.cross_space_read_grants WHERE grant_id=$1", [diagHandoff.id])).rows[0] }, { status: "expired", log_excerpt: null });
    assert.equal((await repository.revokeHandoff({ requestId: randomUUID(), spaceId: ids.target, grantId: secondDiag.id, userId: ids.admin })).status, "revoked");
    assert.equal((await client.query("SELECT log_excerpt FROM data.cross_space_read_grants WHERE grant_id=$1", [secondDiag.id])).rows[0].log_excerpt, null);
  });
});

integration("faces read auth_users picture and Space-scoped harness vendor marks only", async () => {
  const f = await isolatedPostgres("faces", { shard: true });
  try {
    const db = createAuthorityDatabase({ connectionString: f.url.toString(), shardId: "shard-0" });
    for (const [id, image] of [["ada", "https://hub.example/api/avatars/ada/1.png"], ["bob", null], ["outsider", null]]) {
      await f.run(`INSERT INTO control.auth_users(id,name,email,email_verified,created_at,updated_at,image)
        VALUES($1,$1,$1||'@example.test',true,now(),now(),$2)`, [id, image]);
    }
    const spaces = new PostgresSpaceControlRepository(db, "shard-0");
    for (const [spaceId, owner] of [["one", "ada"], ["two", "outsider"]]) {
      await spaces.createSpace({ requestId: randomUUID(), commandId: randomUUID(), spaceId, ownerUserId: owner, name: spaceId });
    }
    await f.run(`INSERT INTO data.space_members(space_id,user_id,role,version,email,display_name,avatar_url,created_at,updated_at)
      VALUES('one','bob','member',1,NULL,'Bob','https://stale.example/bob.png',now(),now())`);
    await f.run("SET session_replication_role = replica");
    for (const [space, channel, harness] of [["one", "chan-1", "claude_code"], ["one", "chan-2", "custom"], ["two", "chan-3", "codex"]]) {
      await f.run(`INSERT INTO data.runs(run_id,owner_user_id,channel_id,status,version,metadata_json,created_at,updated_at) VALUES($1||':1#1','ada',$1,'running',1,'{}',now(),now())`, [channel]);
      await f.run(`INSERT INTO data.instances(instance_id,run_id,channel_id,channel_instance_id,status,version,created_at,updated_at) VALUES($1||':1',$1||':1#1',$1,1,'online',1,now(),now())`, [channel]);
      await f.run(`INSERT INTO data.run_agent_registrations (run_id,space_id,owner_user_id,machine_id,harness,actor_user_id,allocation_id,authorization_digest,grant_revision,grant_execution_revision,policy_revision,policy_execution_revision,requested_json)
        VALUES($1||':1#1',$2,'ada','machine',$3,'ada','allocation-'||$1,repeat('a',64),1,1,1,1,'{}')`, [channel, space, harness]);
    }
    await f.run("SET session_replication_role = origin");

    assert.deepEqual(await db.transaction({ requestId: randomUUID(), operation: "test.faces" }, (tx) => readUserFaces(tx, ["ada", "bob", "nobody"])), [
      { id: "ada", imageUrl: "https://hub.example/api/avatars/ada/1.png" },
      { id: "bob", imageUrl: null },
      { id: "nobody", imageUrl: null },
    ]);
    const agents = await readAgentFaces(db, { requestId: randomUUID(), spaceId: "one", userId: "bob", instanceIds: ["chan-1:1", "chan-2:1", "chan-3:1"] });
    assert.match(agents[0].imageUrl, /^\/agent-vendors\//u);
    assert.deepEqual(agents.slice(1), [{ id: "chan-2:1", imageUrl: null }, { id: "chan-3:1", imageUrl: null }]);
    await assert.rejects(readAgentFaces(db, { requestId: randomUUID(), spaceId: "two", userId: "bob", instanceIds: [] }), code("space_not_found"));
  } finally {
    await f.close();
  }
});

integration("Norn page retirement skips governance/suggest-only pages and dreamSnapshot ignores rerun one-shots", () => withProgram(async (f) => {
  await f.client.query(`UPDATE data.norn_programs SET state='completed', stop_reason=NULL, reported_at=now() - interval '25 hours',
    retired_from_page_at=NULL, updated_at=now() - interval '25 hours' WHERE space_id=$1 AND program_id=$2`, [f.ids.space, f.program]);
  const list = (requestId) => listRetirableCompletedPageNorns(f.database, { requestId, shardId: "shard-0", limit: 50, graceMs: 86_400_000 });
  const has = (rows) => rows.some((r) => r.spaceId === f.ids.space && r.programId === f.program);

  assert.ok((await list("req-normal")).some((r) => r.spaceId === f.ids.space && r.programId === f.program && !r.governance && !r.agentSuggestOnly));
  await f.client.query("UPDATE data.spaces SET metadata_json = jsonb_set(COALESCE(metadata_json, '{}'::jsonb), '{governancePageId}', to_jsonb($2::text)) WHERE space_id=$1", [f.ids.space, f.page]);
  assert.equal(has(await list("req-gov")), false);
  await f.client.query("UPDATE data.spaces SET metadata_json='{}'::jsonb WHERE space_id=$1", [f.ids.space]);
  await f.client.query("UPDATE data.pages SET agent_suggest_only=true WHERE space_id=$1 AND page_id=$2", [f.ids.space, f.page]);
  assert.equal(has(await list("req-suggest")), false);
  await f.client.query("UPDATE data.pages SET agent_suggest_only=false WHERE space_id=$1 AND page_id=$2", [f.ids.space, f.page]);
  assert.equal(await markNornProgramsRetiredFromPage(f.database, { requestId: "req-mark", spaceId: f.ids.space, programIds: [f.program] }), 1);
  assert.equal(has(await list("req-after-mark")), false);

  // dreamSnapshot spentOneShotPrograms ignores page programs whose latest run is running.
  await f.client.query(`INSERT INTO data.page_revisions (space_id,page_id,revision,body,authors_json,conversation_ids,kind,created_at)
    VALUES ($1,$2,1,$3,'[]'::jsonb,'{}'::text[],'edit',now())`, [f.ids.space, f.page, "# Patrol\n\n```norn run patrol\nafter(2026-12-01T00:00Z)->wait\n```\n"]);
  await f.client.query(`UPDATE data.norn_programs SET state='completed', stop_reason=NULL, reported_at=now() - interval '2 hours',
    created_at=now() - interval '3 hours', updated_at=now() - interval '2 hours' WHERE space_id=$1 AND program_id=$2`, [f.ids.space, f.program]);
  const repo = new PostgresPageRepository(f.database);
  assert.deepEqual((await repo.dreamSnapshot({ requestId: "req-before", spaceId: f.ids.space, principal: { kind: "user", id: f.ids.admin } })).pages.find((p) => p.pageId === f.page)?.spentOneShotPrograms, ["patrol"]);
  await f.client.query(`INSERT INTO data.norn_programs (space_id,channel_id,program_id,author_kind,author_id,authority_user_id,source,ledger_json,state,page_id,page_name,created_at,updated_at)
    VALUES ($1,$2,$3,'user',$4,$4,$5,'{}','running',$6,'patrol',now(),now())`, [f.ids.space, f.ids.channel, `${f.ids.space}:program-rerun`, f.ids.admin, f.source, f.page]);
  assert.deepEqual((await repo.dreamSnapshot({ requestId: "req-after", spaceId: f.ids.space, principal: { kind: "user", id: f.ids.admin } })).pages.find((p) => p.pageId === f.page)?.spentOneShotPrograms, []);
}));

integration("Norn due checks, abandonment probes, agent span, and instanceStays ties use bounded indexed plans", async () => {
  const f = await isolatedPostgres("norn_request_due_indexes");
  try {
    await f.client.query(`
      INSERT INTO data.space_members (space_id, user_id, role, version, created_at, updated_at) VALUES ('sp-1', 'u-1', 'owner', 1, now(), now()) ON CONFLICT DO NOTHING;
      INSERT INTO data.norn_programs (space_id, program_id, channel_id, page_id, page_name, author_kind, author_id, authority_user_id, source, state, waits_json, ledger_json, created_at, updated_at)
      SELECT 'sp-1', 'prog-' || g, 'ch-bg-' || (g % 200), CASE WHEN g % 3 = 0 THEN 'page-' || (g % 80) END, CASE WHEN g % 3 = 0 THEN 'patrol' END,
        'user', 'u-1', 'u-1', 'run(@auto, "x")', CASE WHEN g % 10 = 0 THEN 'running' ELSE 'completed' END,
        CASE WHEN g <= 10 THEN '[{"kind":"event"}]'::jsonb END,
        jsonb_build_object('requests', jsonb_build_object('req-' || g, jsonb_build_object('reply', jsonb_build_object('tag', 'Answered'))), 'pad', repeat('x', 800)),
        now() - (g || ' minutes')::interval, now() - (g || ' minutes')::interval
      FROM generate_series(1, 750) g;
      INSERT INTO data.norn_programs (space_id, program_id, channel_id, author_kind, author_id, authority_user_id, source, state, ledger_json, created_at, updated_at)
      SELECT 'sp-other-' || s, 'prog-other-' || s, 'ch-other-' || s, 'user', 'u-1', 'u-1', 'run(@auto, "x")', 'completed', '{}'::jsonb, now(), now() FROM generate_series(1, 4) s;
      INSERT INTO data.norn_requests (space_id, program_id, request_id, request_ref, channel_id, epoch, holder, delivery_message_id, delivered_at, settled_at, created_at)
      SELECT 'sp-other-' || s, 'prog-other-' || s, 'req-other-' || s, 'ref-other-' || s, 'ch-other-' || s, 1, '@auto', 'norn-msg-other-' || s, now(), now(), now() FROM generate_series(1, 4) s;
      INSERT INTO data.norn_programs (space_id, program_id, channel_id, page_id, page_name, author_kind, author_id, authority_user_id, source, state, waits_json, ledger_json, created_at, updated_at)
      VALUES ('sp-1', 'prog-target', 'ch-target', 'page-target', 'patrol', 'user', 'u-1', 'u-1', 'run(@auto, "x")', 'running', NULL,
        jsonb_build_object('requests', jsonb_build_object('req-target-unreleased', jsonb_build_object('reply', jsonb_build_object('tag', 'Answered')))), now() - interval '1 hour', now() - interval '5 minutes');
      INSERT INTO data.norn_requests (space_id, program_id, request_id, request_ref, channel_id, epoch, holder, delivery_message_id, instance_id, delivered_at, settled_at, released_at, created_at)
      SELECT 'sp-1', 'prog-' || ((g % 750) + 1), 'req-' || g, 'ref-' || g, 'ch-bg-' || (g % 200), 1, '@auto', 'norn-msg-' || g, 'inst-bg-' || (g % 400),
        now() - (g || ' minutes')::interval,
        CASE WHEN g % 25 = 0 THEN NULL ELSE now() - (g || ' minutes')::interval END,
        CASE WHEN g % 25 = 0 OR g % 5 = 0 THEN NULL ELSE now() - (g || ' minutes')::interval END,
        now() - (g || ' minutes')::interval
      FROM generate_series(1, 2000) g;
      INSERT INTO data.norn_requests (space_id, program_id, request_id, request_ref, channel_id, epoch, holder, delivery_message_id, instance_id, delegated_away_instance_id, delivered_at, settled_at, released_at, created_at)
      VALUES
        ('sp-1', 'prog-target', 'req-target-open', 'ref-target-open', 'ch-target', 1, '@auto', 'norn-msg-target-open', 'inst-target', NULL, now() - interval '2 minutes', NULL, NULL, now() - interval '2 minutes'),
        ('sp-1', 'prog-target', 'req-target-unreleased', 'ref-target-unreleased', 'ch-target', 1, '@auto', 'norn-msg-target-unreleased', 'inst-target-prev', NULL, now() - interval '20 minutes', now() - interval '10 minutes', NULL, now() - interval '20 minutes'),
        ('sp-1', 'prog-target', 'req-target-released', 'ref-target-released', 'ch-target', 1, '@auto', 'norn-msg-target-released', 'inst-target-old', NULL, now() - interval '50 minutes', now() - interval '40 minutes', now() - interval '39 minutes', now() - interval '50 minutes'),
        ('sp-1', 'prog-target', 'req-target-delegated', 'ref-target-delegated', 'ch-target', 2, '@codex', 'norn-msg-target-delegated', 'inst-target-delegate', 'inst-target-away', now() - interval '15 minutes', now() - interval '12 minutes', now() - interval '11 minutes', now() - interval '15 minutes');
      INSERT INTO data.agent_message_executions (binding_id, space_id, channel_id, run_id, instance_id, execution_id, revision, binding_digest, report_digest, source_message_id, source_entity_version, source_body_hash, source_sequence, source_count, state, started_at_millis, updated_at_millis, finished_at_millis, created_at, observed_at, expires_at)
      SELECT 'bind-' || g, 'sp-1', 'ch-bg-' || (g % 200), 'run-' || (g % 500), 'inst-bg-' || (g % 400), 'exec-' || g, 1, repeat('d', 64), repeat('e', 64), 'msg-' || g, 1, repeat('f', 64), g, 1,
        CASE WHEN g % 50 = 0 THEN 'interrupted' ELSE 'completed' END, 1700000000000 + g * 1000, 1700000001000 + g * 1000, 1700000001000 + g * 1000, now(), now(), now() + interval '30 days'
      FROM generate_series(1, 12000) g;
      INSERT INTO data.agent_message_executions (binding_id, space_id, channel_id, run_id, instance_id, execution_id, revision, binding_digest, report_digest, source_message_id, source_entity_version, source_body_hash, source_sequence, source_count, state, started_at_millis, updated_at_millis, finished_at_millis, created_at, observed_at, expires_at)
      VALUES ('bind-target-cut', 'sp-1', 'ch-target', 'run-target', 'inst-target', 'exec-target-1', 1, repeat('d', 64), repeat('e', 64), 'norn-msg-target-open', 1, repeat('f', 64), 1, 1, 'interrupted', 1700099999000, 1700099999500, 1700099999500, now(), now(), now() + interval '30 days');
      INSERT INTO data.messages (space_id, channel_id, message_id, timeline_sequence, entity_version, author_kind, author_id, message_kind, content_hash, payload_kind, payload_ref, sent_at, edited_at, updated_at, search_rank_sequence, created_at)
      SELECT 'sp-1', 'ch-target', 'msg-agent-' || g, g, 1, CASE WHEN g % 3 = 0 THEN 'user' ELSE 'agent' END, CASE WHEN g % 3 = 0 THEN 'u-1' WHEN g % 5 = 0 THEN 'ch-target:2' ELSE 'ch-target:1' END,
        'xmatrix.message.text', 'h', 'inline', 'inline', now() - ((1000 - g) || ' seconds')::interval, now() - ((1000 - g) || ' seconds')::interval, now(), 'sr-' || lpad(g::text, 8, '0'), now()
      FROM generate_series(1, 800) g
    `);
    await f.client.query("VACUUM ANALYZE data.norn_programs, data.norn_requests, data.agent_message_executions, data.messages");

    const abandonSql = `SELECT 1 FROM data.norn_requests request WHERE request.channel_id=$1 AND request.settled_at IS NULL
      AND (request.delivery_message_id=ANY($2::text[]) OR EXISTS (SELECT 1 FROM data.agent_message_executions cut
        WHERE cut.instance_id=$3 AND cut.source_message_id=request.delivery_message_id AND cut.state='interrupted')) LIMIT 1`;
    for (const generic of [false, true]) {
      const mode = generic ? "force_generic_plan" : "auto";
      const duePlan = await explainPlanNodes(f.client, `SELECT ${NORN_CHANNEL_DUE_SQL} AS norn_due`, ["ch-target"], { generic, statementName: `norn_due_${mode}` });
      const dueSeq = duePlan.nodes.filter((n) => n["Node Type"] === "Seq Scan").map((n) => n["Relation Name"]);
      for (const rel of ["norn_requests", "norn_programs", "agent_message_executions"]) assert.ok(!dueSeq.includes(rel), `${mode}: Seq Scan on ${rel}`);
      const dueIdx = new Set(duePlan.nodes.map((n) => n["Index Name"]).filter(Boolean));
      for (const idx of ["norn_requests_channel_unreleased_idx", "norn_requests_channel_delegated_away_idx", "norn_requests_space_channel_settled_idx", "agent_message_executions_instance_started_idx"]) {
        assert.ok(dueIdx.has(idx), `${mode}: missing ${idx}`);
      }
      assert.ok(!dueIdx.has("norn_requests_space_id_request_ref_key"));
      assert.ok((duePlan.root["Shared Hit Blocks"] ?? 0) + (duePlan.root["Shared Read Blocks"] ?? 0) <= 250);

      const abPlan = await explainPlanNodes(f.client, abandonSql, ["ch-target", ["other-msg"], "inst-target"], { generic, statementName: `norn_abandon_${mode}` });
      assert.ok(!abPlan.nodes.some((n) => n["Node Type"] === "Seq Scan" && n["Relation Name"] === "agent_message_executions"));
      assert.ok(abPlan.nodes.some((n) => n["Index Name"] === "agent_message_executions_instance_started_idx"));
      assert.ok((abPlan.root["Shared Hit Blocks"] ?? 0) + (abPlan.root["Shared Read Blocks"] ?? 0) <= 25);

      const waitPlan = await explainPlanNodes(f.client,
        "SELECT p.space_id, p.channel_id, p.program_id FROM data.norn_programs p WHERE p.state='running' AND p.stop_reason IS NULL AND p.waits_json IS NOT NULL AND ($1::text IS NULL OR p.space_id=$1) ORDER BY p.program_id LIMIT 200",
        ["sp-1"], { generic, statementName: `norn_wait_${mode}` });
      assert.ok(waitPlan.nodes.some((n) => n["Index Name"] === "norn_programs_waiting_active_idx"));

      const spanPlan = await explainPlanNodes(f.client,
        "SELECT sent_at, edited_at FROM data.messages WHERE space_id=$1 AND channel_id=$2 AND author_kind='agent' AND author_id=$3 AND sent_at < now() AND message_kind='xmatrix.message.text' AND deleted_at IS NULL ORDER BY sent_at DESC LIMIT 1",
        ["sp-1", "ch-target", "ch-target:2"], { generic, statementName: `agent_span_${mode}` });
      const spanIdx = new Set(spanPlan.nodes.map((n) => n["Index Name"]).filter(Boolean));
      assert.ok(spanIdx.has("messages_channel_agent_text_sent_idx") && !spanIdx.has("messages_channel_history_idx") && !spanIdx.has("messages_admin_metadata_idx"));
    }

    // instanceStays tie preservation and bounded agent_launches loops across 100 historical NULL-instance rows.
    const tieSettled = new Date(Date.now() - 60_000).toISOString();
    const olderSettled = new Date(Date.now() - 120_000).toISOString();
    const ledgerRequests = Object.fromEntries([
      ...Array.from({ length: 100 }, (_, i) => [`req-hist-${i + 1}`, { reply: { tag: "Answered" } }]),
      ["req-tie-a", { reply: { tag: "Answered" } }],
      ["req-tie-b", { reply: { tag: "Answered" } }],
      ["req-release-me", { reply: { tag: "Answered" } }],
    ]);
    await f.client.query(`INSERT INTO data.norn_programs (space_id, program_id, channel_id, page_id, page_name, author_kind, author_id, authority_user_id, source, state, ledger_json, created_at, updated_at)
      VALUES ('sp-1', 'prog-hist', 'ch-hist', 'page-hist', 'patrol', 'user', 'u-1', 'u-1', 'run(@auto, "x")', 'running', $1::jsonb, now() - interval '2 days', now())`, [JSON.stringify({ requests: ledgerRequests })]);
    await f.client.query(`INSERT INTO data.norn_requests (space_id, program_id, request_id, request_ref, channel_id, epoch, holder, delivery_message_id, instance_id, delivered_at, settled_at, released_at, created_at)
      SELECT 'sp-1', 'prog-hist', 'req-hist-' || g, 'ref-hist-' || g, 'ch-hist', 1, '@auto', 'norn:ref-hist-' || g || ':1', NULL,
        now() - ((200 + g) || ' minutes')::interval, now() - ((190 + g) || ' minutes')::interval, now() - ((189 + g) || ' minutes')::interval, now() - ((200 + g) || ' minutes')::interval
      FROM generate_series(1, 100) g`);
    await f.client.query(`INSERT INTO data.agent_launches (launch_id, space_id, channel_id, trigger_id, launch_kind, owner_user_id, run_id, instance_id, execution_key, control_id, machine_id, state, spawn_payload_json, attempt, next_attempt_at, retryable, daemon_offline, version, created_at, updated_at)
      SELECT 'launch-hist-' || g, 'sp-1', 'ch-hist', 'norn:ref-hist-' || g || ':1', 'message', 'u-1', 'run-hist-' || g, 'inst-hist-' || g, 'exec-hist-' || g, 'ctrl-hist-' || g, 'mach-1', 'connected', '{}'::jsonb, 0, now(), false, false, 1, now(), now()
      FROM generate_series(1, 100) g`);
    await f.client.query(`INSERT INTO data.norn_requests (space_id, program_id, request_id, request_ref, channel_id, epoch, holder, delivery_message_id, instance_id, delivered_at, settled_at, released_at, created_at)
      VALUES
        ('sp-1', 'prog-hist', 'req-tie-a', 'ref-tie-a', 'ch-hist', 1, '@auto', 'norn:ref-tie-a:1', NULL, $1::timestamptz - interval '10 seconds', $1::timestamptz, NULL, $1::timestamptz - interval '10 seconds'),
        ('sp-1', 'prog-hist', 'req-tie-b', 'ref-tie-b', 'ch-hist', 1, '@auto', 'norn:ref-tie-b:1', NULL, $1::timestamptz - interval '10 seconds', $1::timestamptz, NULL, $1::timestamptz - interval '10 seconds'),
        ('sp-1', 'prog-hist', 'req-release-me', 'ref-release-me', 'ch-hist', 1, '@auto', 'norn:ref-release-me:1', NULL, $2::timestamptz - interval '10 seconds', $2::timestamptz, NULL, $2::timestamptz - interval '10 seconds')`, [tieSettled, olderSettled]);
    await f.client.query(`INSERT INTO data.agent_launches (launch_id, space_id, channel_id, trigger_id, launch_kind, owner_user_id, run_id, instance_id, execution_key, control_id, machine_id, state, spawn_payload_json, attempt, next_attempt_at, retryable, daemon_offline, version, created_at, updated_at)
      VALUES
        ('launch-tie-a', 'sp-1', 'ch-hist', 'norn:ref-tie-a:1', 'message', 'u-1', 'run-tie-a', 'inst-tie-a', 'exec-tie-a', 'ctrl-tie-a', 'mach-1', 'connected', '{}'::jsonb, 0, now(), false, false, 1, now(), now()),
        ('launch-tie-b', 'sp-1', 'ch-hist', 'norn:ref-tie-b:1', 'message', 'u-1', 'run-tie-b', 'inst-tie-b', 'exec-tie-b', 'ctrl-tie-b', 'mach-1', 'connected', '{}'::jsonb, 0, now(), false, false, 1, now(), now()),
        ('launch-rel', 'sp-1', 'ch-hist', 'norn:ref-release-me:1', 'message', 'u-1', 'run-rel', 'inst-rel', 'exec-rel', 'ctrl-rel', 'mach-1', 'connected', '{}'::jsonb, 0, now(), false, false, 1, now(), now())`);
    await f.client.query("VACUUM ANALYZE data.norn_programs, data.norn_requests, data.agent_launches");

    assert.equal(new Date((await f.client.query(`SELECT ${NORN_CHANNEL_DUE_SQL} AS norn_due`, ["ch-hist"])).rows[0].norn_due).toISOString(), olderSettled);
    await f.client.query("UPDATE data.norn_requests SET released_at = now() WHERE request_id = 'req-release-me'");
    assert.equal((await f.client.query(`SELECT ${NORN_CHANNEL_DUE_SQL} AS norn_due`, ["ch-hist"])).rows[0].norn_due, null);
    const tiePlan = await explainPlanNodes(f.client, `SELECT ${NORN_CHANNEL_DUE_SQL} AS norn_due`, ["ch-hist"], { generic: true, statementName: "test_norn_stays_tie_generic" });
    const launchLoops = tiePlan.nodes.filter((n) => n["Relation Name"] === "agent_launches").reduce((s, n) => s + Number(n["Actual Loops"] ?? 0), 0);
    assert.ok(launchLoops <= 25, `expected bounded agent_launches loops <= 25, got ${launchLoops}`);
  } finally {
    await f.close();
  }
});

integration("PostgresNornProgramRepository reads requests, delivery settlement, and Space authority in a fresh snapshot after FOR UPDATE", async () => {
  const f = await isolatedPostgres("norn_mvcc_lock", { shard: true });
  const holder = new Client({ connectionString: f.url.toString() });
  const waiterDb = createAuthorityDatabase({
    connectionString: f.url.toString(),
    shardId: "shard-0",
    applicationName: "norn-mvcc-waiter",
    statementTimeoutMs: 5_000,
    transactionTimeoutMs: 10_000,
    lockTimeoutMs: 5_000,
  });
  try {
    await holder.connect();
    const spaceId = "sp-mvcc", channelId = "ch-mvcc", programId = "prog-mvcc", userId = "u-owner", eventId = "evt-mvcc";
    await f.client.query(`INSERT INTO control.space_placement (space_id,shard_id,placement_epoch,state,target_shard_id,plan_class,created_at,updated_at)
      VALUES ($1,'shard-0',1,'active',NULL,'test',now(),now())`, [spaceId]);
    await f.client.query(`INSERT INTO data.spaces (space_id,owner_user_id,name,search_rank_sequence,version,metadata_json,created_at,updated_at)
      VALUES ($1,$2,'MVCC',$1,1,'{}',now(),now())`, [spaceId, userId]);
    await f.client.query(`INSERT INTO data.space_members (space_id,user_id,role,version,created_at,updated_at)
      VALUES ($1,$2,'owner',1,now(),now())`, [spaceId, userId]);
    await f.client.query(`INSERT INTO data.channels (channel_id,space_id,name,name_key,mode,search_rank_sequence,version,metadata_json,created_at,updated_at)
      VALUES ($1,$2,$1,$1,'open',$1,1,'{}',now(),now())`, [channelId, spaceId]);
    await f.client.query(`INSERT INTO data.norn_programs (space_id,program_id,channel_id,author_kind,author_id,source,ledger_json,state,authority_user_id,revision,created_at,updated_at)
      VALUES ($1,$2,$3,'user',$4,'src','{"rev":0}'::jsonb,'running',$4,1,now(),now())`, [spaceId, programId, channelId, userId]);
    await f.client.query(`INSERT INTO data.norn_event_deliveries (space_id,channel_id,program_id,event_id,payload_json,created_at)
      VALUES ($1,$2,$3,$4,'{}'::jsonb,now())`, [spaceId, channelId, programId, eventId]);

    const repo = new PostgresNornProgramRepository(waiterDb, { spaceId, shardId: "shard-0", placementEpoch: 1 });
    const waitForLockWait = async () => {
      const deadline = Date.now() + 3_000;
      while (Date.now() < deadline) {
        const res = await f.client.query(
          `SELECT 1 FROM pg_stat_activity WHERE datname=current_database() AND wait_event_type='Lock' LIMIT 1`,
        );
        if (res.rowCount) return;
        await new Promise((r) => setTimeout(r, 15));
      }
      assert.fail("waiter did not block on FOR UPDATE");
    };

    // 1. Concurrent deliverEvent for the same eventId must see delivered_at settled by winner and NOT re-deliver.
    await holder.query("BEGIN");
    await holder.query("SELECT 1 FROM data.norn_programs WHERE space_id=$1 AND program_id=$2 FOR UPDATE", [spaceId, programId]);
    await holder.query(`UPDATE data.norn_programs SET ledger_json='{"rev":1}'::jsonb, revision=2 WHERE space_id=$1 AND program_id=$2`, [spaceId, programId]);
    await holder.query(`INSERT INTO data.norn_requests (space_id,program_id,request_id,request_ref,epoch,holder,delivery_message_id,channel_id,created_at)
      VALUES ($1,$2,'req-1','ref1',0,'@auto','norn:ref1:0',$3,now())`, [spaceId, programId, channelId]);
    await holder.query("UPDATE data.norn_event_deliveries SET delivered_at=now() WHERE space_id=$1 AND program_id=$2 AND event_id=$3", [spaceId, programId, eventId]);
    let duplicateStepCalled = false;
    const dupDelivery = repo.deliverEvent({ requestId: "mvcc-1", channelId, programId, eventId }, () => {
      duplicateStepCalled = true;
      return { result: "duplicate" };
    });
    await waitForLockWait();
    await holder.query("COMMIT");
    assert.equal(await dupDelivery, undefined);
    assert.equal(duplicateStepCalled, false);

    // 2. Concurrent advance must see newly committed norn_requests rows matching the new ledger_json (no torn read).
    await holder.query("BEGIN");
    await holder.query("SELECT 1 FROM data.norn_programs WHERE space_id=$1 AND program_id=$2 FOR UPDATE", [spaceId, programId]);
    await holder.query(`UPDATE data.norn_programs SET ledger_json='{"rev":2}'::jsonb, revision=3 WHERE space_id=$1 AND program_id=$2`, [spaceId, programId]);
    await holder.query(`INSERT INTO data.norn_requests (space_id,program_id,request_id,request_ref,epoch,holder,delivery_message_id,channel_id,created_at)
      VALUES ($1,$2,'req-2','ref2',0,'@auto','norn:ref2:0',$3,now())`, [spaceId, programId, channelId]);
    let seenAdvance = null;
    const adv = repo.advance({ requestId: "mvcc-2", channelId, programId }, (ctx) => {
      seenAdvance = { ledger: ctx.ledger, requestIds: ctx.requests.map((r) => r.requestId) };
      return { result: "ok" };
    });
    await waitForLockWait();
    await holder.query("COMMIT");
    await adv;
    assert.deepEqual(seenAdvance, { ledger: { rev: 2 }, requestIds: ["req-1", "req-2"] });

    // 3. Concurrent removal of the program's authority user from Space must be visible after FOR UPDATE.
    await holder.query("BEGIN");
    await holder.query("SELECT 1 FROM data.norn_programs WHERE space_id=$1 AND program_id=$2 FOR UPDATE", [spaceId, programId]);
    await holder.query(`UPDATE data.norn_programs SET ledger_json='{"rev":3}'::jsonb, revision=4 WHERE space_id=$1 AND program_id=$2`, [spaceId, programId]);
    await holder.query("DELETE FROM data.space_members WHERE space_id=$1 AND user_id=$2", [spaceId, userId]);
    let seenAuth = null;
    const authAdv = repo.advance({ requestId: "mvcc-3", channelId, programId }, (ctx) => {
      seenAuth = { ledger: ctx.ledger, stopReason: ctx.stopReason };
      return { result: "ok" };
    });
    await waitForLockWait();
    await holder.query("COMMIT");
    await authAdv;
    assert.deepEqual(seenAuth, { ledger: { rev: 3 }, stopReason: NORN_AUTHORITY_LEFT_SPACE });
  } finally {
    await holder.end().catch(() => {});
    await waiterDb.close?.();
    await f.close();
  }
});
