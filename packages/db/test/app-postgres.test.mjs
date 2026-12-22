import assert from "node:assert/strict";
import { createHash, randomUUID } from "node:crypto";
import { APP_CONNECTOR_PROVIDER_MANIFESTS, COMMAND_RESULT_ANNOTATION_NAMESPACE } from "@xmatrix/protocol";
import {
  AppControlError,
  createAuthorityDatabase,
  DatabaseCommitUnknownError,
  PostgresAppActionRequestRepository,
  PostgresAppCredentialRepository,
  PostgresAppPermissionRepository,
  PostgresAppRepository,
  PostgresContentRepository,
  PostgresMessageRepository,
  PostgresSpaceControlRepository,
  PostgresStripeAccountRepository,
} from "../dist/index.js";
import { withIsolatedDb } from "./pg-seed.fixture.mjs";
import { connectorDatabase, integration, seedOwnedTestSpace } from "./postgres-database.fixture.mjs";
import { recoveringDatabase } from "./response-fault-postgres.fixture.mjs";
import { spaceSecretFixture } from "./space-secret-postgres.fixture.mjs";

const at = "2026-10-02T00:00:00.000Z";
const later = "2100-01-01T00:00:00.000Z";
const material = "test-secret-catalog-key";
const policy = { allowed: ["ingressKey", "signingSecret", "apiToken"] };
const DAY = 86_400_000;
const sha = (text) => createHash("sha256").update(text).digest("hex");

async function addConnection(sql, space, providerId, providerName = providerId) {
  await sql(`INSERT INTO data.app_connector_connections
    (space_id,connection_id,version,provider_id,provider_name,status,auth_mode,scopes_json,secret_refs_json,
     capabilities_json,channel_ids_json,created_by,search_rank_sequence,created_at,updated_at)
    VALUES ($2,$2||':'||$3,1,$3,$4,'configured','api-token','[]','[]','[]','[]','owner',$2||':rank-'||$3,$1,$1)`,
  [at, space, providerId, providerName]);
}

async function addChannel(sql, space, name, { mode = "open", metadata = {}, id = `${space}:${name}` } = {}) {
  await sql(`INSERT INTO data.channels (channel_id,space_id,name,name_key,mode,search_rank_sequence,version,metadata_json,created_at,updated_at)
    VALUES ($2,$3,$4,$4,$5,$2||':rank',1,$6::jsonb,$1,$1)`, [at, id, space, name, mode, JSON.stringify(metadata)]);
  return id;
}

async function addRelation(sql, space, { relationId, providerId = "webhook", channelId, sourceKind = "repository", sourceRef, features = ["delivery"], createdBy = "owner", timestamp = at }) {
  await sql(`INSERT INTO data.app_source_relations (relation_id,connection_id,space_id,channel_id,source_kind,source_ref,features_json,version,created_by,created_at,updated_at)
    VALUES ($2,$3||':'||$4,$3,$5,$6,$7,$8::jsonb,1,$9,$1,$1)`,
  [timestamp, relationId, space, providerId, channelId, sourceKind, sourceRef, JSON.stringify(features), createdBy]);
}

async function withDatabase(run) {
  const { client, database, sql } = await connectorDatabase("app-credential-test");
  const space = `credential-space-${randomUUID()}`;
  try {
    await sql(`INSERT INTO data.space_members (space_id,user_id,role,version,created_at,updated_at) VALUES
      ($2,'owner','owner',1,$1,$1),($2,'member','member',1,$1,$1)`, [at, space]);
    await addConnection(sql, space, "webhook", "Webhook");
    await run({ sql, database, space, apps: new PostgresAppRepository(database), credentials: new PostgresAppCredentialRepository(database, material) });
  } finally {
    for (const table of ["app_connector_executions", "app_connector_action_requests", "app_connector_credentials",
      "app_source_relations", "app_github_installation_links", "app_connector_connections",
      "channels", "space_members", "app_slack_workspace_claims"]) {
      await sql(`DELETE FROM data.${table} WHERE space_id=$1`, [space]);
    }
    await database.close?.();
    await client.end();
  }
}

async function withDatabasePair(setup, run) {
  await withDatabase(async (a) => {
    await withDatabase(async (b) => {
      if (setup) { await setup(a); await setup(b); }
      await run(a, b);
    });
  });
}

integration("credentials, encryption, cross-Space isolation, permissions, and check account tracking", async () => {
  await withDatabasePair(null, async (a, b) => {
    const { sql, space, apps, credentials } = a;
    const written = await credentials.put({ requestId: "put-1", spaceId: space, providerId: "webhook", actorUserId: "owner", fields: { ingressKey: "key-1", apiToken: "tok-secret" }, policy, at });
    assert.deepEqual(written, { connectionId: `${space}:webhook`, credentialFields: ["apiToken", "ingressKey"] });
    const stored = (await sql("SELECT * FROM data.app_connector_credentials WHERE space_id=$1", [space])).rows[0];
    assert.doesNotMatch(JSON.stringify(stored), /tok-secret|key-1/u);
    assert.deepEqual(stored.field_names_json, ["apiToken", "ingressKey"]);

    assert.deepEqual(await credentials.readGenerated({ requestId: "r1", spaceId: space, providerId: "webhook", actorUserId: "owner", generated: ["ingressKey"] }), { ingressKey: "key-1" });
    await assert.rejects(credentials.readGenerated({ requestId: "r2", spaceId: space, providerId: "webhook", actorUserId: "member", generated: ["ingressKey"] }), (e) => e instanceof AppControlError && e.status === 404);
    await assert.rejects(credentials.put({ requestId: "p2", spaceId: space, providerId: "webhook", actorUserId: "member", fields: { apiToken: "x" }, policy, at }), (e) => e instanceof AppControlError && e.status === 404);
    await assert.rejects(credentials.put({ requestId: "p3", spaceId: space, providerId: "webhook", actorUserId: "owner", fields: { unknownField: "x" }, policy, at }), (e) => e instanceof AppControlError && e.status === 400);

    const merged = await credentials.put({ requestId: "p4", spaceId: space, providerId: "webhook", actorUserId: "owner", fields: { apiToken: null, signingSecret: "sig" }, policy, at });
    assert.deepEqual(merged.credentialFields, ["ingressKey", "signingSecret"]);
    const resolved = await credentials.resolve({ requestId: "res-1", spaceId: space, providerId: "webhook" });
    assert.deepEqual([resolved.values, resolved.status, resolved.createdBy], [{ ingressKey: "key-1", signingSecret: "sig" }, "configured", "owner"]);
    await assert.rejects(new PostgresAppCredentialRepository(a.database, "another-key").resolve({ requestId: "res-2", spaceId: space, providerId: "webhook" }), /integrity check failed/u);

    // Cross-Space isolation & transplanted ciphertext rejection.
    await b.credentials.put({ requestId: randomUUID(), spaceId: b.space, providerId: "webhook", actorUserId: "owner", fields: { apiToken: "space-b-token" }, policy, at });
    assert.equal(await credentials.resolve({ requestId: randomUUID(), spaceId: `absent-${randomUUID()}`, providerId: "webhook" }), null);
    await sql(`UPDATE data.app_connector_credentials target SET encrypted_value_json=source.encrypted_value_json
      FROM data.app_connector_credentials source WHERE target.connection_id=$1 AND source.connection_id=$2`, [`${b.space}:webhook`, `${space}:webhook`]);
    await assert.rejects(credentials.resolve({ requestId: randomUUID(), spaceId: b.space, providerId: "webhook" }), (e) => e.code === "secret_authority_corrupt");
    assert.equal((await credentials.resolve({ requestId: randomUUID(), spaceId: space, providerId: "webhook" })).values.ingressKey, "key-1");

    // Check tracks connectedAccount across pass/fail/disconnect/spoof/empty-pass.
    const readConn = async (actor = "member") => (await apps.getConnection({ requestId: randomUUID(), connectionId: `${space}:webhook`, actorUserId: actor })).connection;
    const memberView = await readConn("member");
    assert.deepEqual(memberView.credentialFields, ["ingressKey", "signingSecret"]);
    assert.doesNotMatch(JSON.stringify(memberView), /key-1|sig-1/u);
    const check = async (input) => apps.command({ commandId: randomUUID(), connectionId: `${space}:webhook`, expectedVersion: (await readConn()).version, principal: { kind: "user", id: "owner" }, message: "checked", ...input }, "check");
    await check({ ok: true, account: "owner@example.com" });
    assert.equal((await readConn()).metadata.connectedAccount, "owner@example.com");
    await check({ ok: false, message: "refused", account: "other@example.com" });
    assert.equal((await readConn()).metadata.connectedAccount, "owner@example.com");
    await check({ ok: true, account: "next@example.com" });
    assert.equal((await readConn()).metadata.connectedAccount, "next@example.com");
    const save = (body) => apps.upsert({ commandId: randomUUID(), spaceId: space, actorUserId: "owner", at: new Date().toISOString(), provider: { id: "webhook", name: "Webhook", authMode: "api-token", scopes: [], secretRefs: [], capabilities: [], metadataFields: [] }, body });
    await save({ status: "disconnected" });
    assert.equal((await readConn()).metadata.connectedAccount, "next@example.com");
    await save({ status: "configured", metadata: { connectedAccount: "spoof@example.com" } });
    assert.equal((await readConn()).metadata.connectedAccount, "next@example.com");
    await check({ ok: true });
    assert.equal((await readConn()).metadata?.connectedAccount, undefined);

    // App permissions lifecycle.
    const permissions = new PostgresAppPermissionRepository(a.database);
    const pBase = { spaceId: space, providerId: "webhook", actorUserId: "owner", at };
    const readPerm = (actor) => permissions.read({ ...pBase, actorUserId: actor, requestId: randomUUID() });
    assert.equal(await readPerm("member"), null);
    for (const mode of ["write", "ask", "read", null]) {
      await permissions.set({ ...pBase, requestId: randomUUID(), mode });
      assert.equal(await readPerm("member"), mode);
      assert.equal(await permissions.mode({ connectionId: `${space}:webhook`, requestId: randomUUID() }), mode);
    }
    await permissions.set({ ...pBase, requestId: randomUUID(), mode: "read" });
    for (const actor of ["member", "stranger"]) await assert.rejects(permissions.set({ ...pBase, actorUserId: actor, requestId: randomUUID(), mode: "write" }), (e) => e.status === 404);
    await assert.rejects(readPerm("stranger"), (e) => e.status === 404);
    await assert.rejects(permissions.set({ ...pBase, requestId: randomUUID(), mode: "allow" }), (e) => e.status === 400);

    // Version tamper breaks integrity; deleting connection deletes credentials & permission.
    await sql("UPDATE data.app_connector_credentials SET version=version+1 WHERE space_id=$1", [space]);
    await assert.rejects(credentials.resolve({ requestId: "res-3", spaceId: space, providerId: "webhook" }), /integrity check failed/u);
    await apps.command({ commandId: `delete-${space}`, spaceId: space, providerId: "webhook", principal: { kind: "user", id: "owner" } }, "delete");
    assert.equal((await sql("SELECT count(*)::int AS n FROM data.app_connector_credentials WHERE space_id=$1", [space])).rows[0].n, 0);
    await assert.rejects(permissions.mode({ connectionId: `${space}:webhook`, requestId: randomUUID() }), (e) => e.status === 404);
  });
});

integration("participant/viewer/Agent role boundaries, execution remedies, event routes, and batched connection lists", async () => {
  await withDatabase(async ({ sql, database, space, apps, credentials }) => {
    await sql(`INSERT INTO data.space_members (space_id,user_id,role,version,created_at,updated_at) VALUES
      ($2,'participant','participant',1,$1,$1),($2,'viewer','viewer',1,$1,$1)`, [at, space]);
    const intakeId = await addChannel(sql, space, "intake", { metadata: { intakeOf: "participant" } });
    const workId = await addChannel(sql, space, "work");
    const connectionId = `${space}:webhook`;

    const conn = (actor, use) => apps.getConnection({ requestId: randomUUID(), connectionId, actorUserId: actor, channelId: intakeId, use });
    const cmd = (actor, kind, input, channelId = intakeId) => apps.command({ commandId: randomUUID(), connectionId, channelId, principal: { kind: "user", id: actor }, ...input }, kind);
    const refused = (e) => e instanceof AppControlError && e.code === "channel_not_found";
    const spaceRefused = (e) => e instanceof AppControlError && e.code === "space_not_found";
    for (const actor of ["participant", "viewer"]) {
      assert.equal((await conn(actor)).connection.id, connectionId);
      await assert.rejects(conn(actor, true), (e) => refused(e) || spaceRefused(e));
      await assert.rejects(apps.getConnection({ requestId: randomUUID(), connectionId, actorUserId: actor, use: true }), spaceRefused);
      await assert.rejects(apps.listConnections({ requestId: randomUUID(), spaceId: space, actorUserId: actor, use: true, limit: 10 }), spaceRefused);
      await assert.rejects(cmd(actor, "put-relation", { sourceKind: "repository", sourceRef: "webhook:deploys", features: ["delivery"] }), refused);
      await assert.rejects(cmd(actor, "record-execution", { executionId: `run-${actor}-${space}`, messageId: "m1", actionId: "post" }), refused);
    }
    assert.equal((await conn("member", true)).connection.id, connectionId);
    assert.equal((await apps.getConnection({ requestId: randomUUID(), connectionId, actorUserId: "member", use: true })).connection.id, connectionId);
    assert.equal((await cmd("member", "put-relation", { sourceKind: "repository", sourceRef: "webhook:deploys", features: ["delivery"] })).relation.channelId, intakeId);

    // Failed execution remedy, agent attribution, and scoped retry.
    const execId = `run-${space}`;
    await cmd("member", "record-execution", { executionId: execId, messageId: "m1", actionId: "web_session", retryCommand: "@webhook:web_session:*", resultVisibility: "private" }, workId);
    await assert.rejects(cmd("member", "finalize-execution", { executionId: execId, expectedVersion: 1, status: "failed", reason: "expired", remedy: "credential:../secret" }, workId), (e) => e instanceof AppControlError);
    await cmd("member", "finalize-execution", { executionId: execId, expectedVersion: 1, status: "failed", reason: "expired", remedy: "credential:webSession" }, workId);
    const listedExec = (await apps.listExecutions({ requestId: randomUUID(), spaceId: space, actorUserId: "owner", limit: 10 })).executions.find((r) => r.id === execId);
    assert.deepEqual([listedExec.remedy, listedExec.retryable, listedExec.resultVisibility, listedExec.retryCommand, listedExec.requestedByAgent],
      [{ kind: "credential", field: "webSession" }, true, "private", undefined, undefined]);
    await cmd("member", "record-execution", { executionId: `${execId}-agent`, messageId: "m2", actionId: "web_session", requestedByAgent: "claude", requestedByAgentHarness: "claude" }, workId);
    const byAgent = (await apps.listExecutions({ requestId: randomUUID(), spaceId: space, actorUserId: "owner", limit: 10 })).executions.find((r) => r.id === `${execId}-agent`);
    assert.deepEqual([byAgent.requestedByAgent, byAgent.requestedByAgentHarness], ["claude", "claude"]);
    assert.deepEqual(await apps.executionRetry({ requestId: randomUUID(), spaceId: space, executionId: execId, actorUserId: "member" }),
      { channelId: workId, requestedBy: "member", command: "@webhook:web_session:*", visibility: "private" });
    await assert.rejects(apps.executionRetry({ requestId: randomUUID(), spaceId: space, executionId: execId, actorUserId: "stranger" }), (e) => e instanceof AppControlError);

    // Event routes obey subscriber role, Space deletion, and connection status while retaining rows.
    const mineId = await addChannel(sql, space, "mine", { metadata: { intakeOf: "member" } });
    await addRelation(sql, space, { relationId: `${space}:r-owner`, channelId: workId, sourceRef: "webhook:owner-src", createdBy: "owner" });
    await addRelation(sql, space, { relationId: `${space}:r-member`, channelId: mineId, sourceRef: "webhook:member-src", createdBy: "member" });
    const routes = (sourceRef) => apps.connectorEventRoutes({ requestId: randomUUID(), connectionId, sourceRef, limit: 10 });
    assert.deepEqual(await routes("Webhook:Owner-Src"), [{ spaceId: space, channelId: workId, authorityRootUserId: "owner", spaceMetadata: {}, features: ["delivery"] }]);
    assert.deepEqual((await routes("webhook:member-src")).map((r) => r.authorityRootUserId), ["member"]);
    await sql("UPDATE data.space_members SET role='participant' WHERE space_id=$1 AND user_id='member'", [space]);
    assert.deepEqual(await routes("webhook:member-src"), []);
    await sql("UPDATE data.space_members SET role='viewer' WHERE space_id=$1 AND user_id='member'", [space]);
    assert.deepEqual(await routes("webhook:member-src"), []);
    assert.ok((await sql("SELECT count(*)::int AS n FROM data.app_source_relations WHERE space_id=$1", [space])).rows[0].n >= 2);
    await sql(`INSERT INTO data.space_deletions(space_id,space_name,owner_user_id,requested_at,purge_after,state,members_json,automations_json,version,updated_at)
      VALUES($1,'test','owner',$2,$2::timestamptz+interval '1 day','scheduled','[]','[]',1,$2)`, [space, at]);
    try { assert.deepEqual(await routes("webhook:owner-src"), []); }
    finally { await sql("DELETE FROM data.space_deletions WHERE space_id=$1", [space]); }

    // Batched listConnections across 25 connections stays within <=10 queries (XMATRIX-HUB-4S).
    for (let i = 0; i < 24; i++) await addConnection(sql, space, `p${String(i).padStart(2, "0")}`);
    const chA = await addChannel(sql, space, "batch-a"), chB = await addChannel(sql, space, "batch-b");
    await addRelation(sql, space, { relationId: `${space}:b1`, providerId: "p00", channelId: chA, sourceRef: "p00:two" });
    await addRelation(sql, space, { relationId: `${space}:b2`, providerId: "p00", channelId: chA, sourceRef: "p00:one" });
    await addRelation(sql, space, { relationId: `${space}:b3`, providerId: "p00", channelId: chB, sourceRef: "p00:other" });
    await addRelation(sql, space, { relationId: `${space}:b4`, providerId: "p23", channelId: chA, sourceKind: "issue", sourceRef: "p23:late" });
    await credentials.put({ requestId: "put-batch", spaceId: space, providerId: "webhook", actorUserId: "owner", fields: { apiToken: "tok" }, policy, at });
    let queries = 0;
    const counted = {
      cacheMode: database.cacheMode,
      transaction: (opts, run) => database.transaction(opts, (tx) => run(new Proxy(tx, {
        get: (target, key) => key === "query" ? (...args) => { queries += 1; return target.query(...args); }
          : typeof target[key] === "function" ? target[key].bind(target) : target[key],
      }))),
    };
    const { connections, cursor } = await new PostgresAppRepository(counted).listConnections({ requestId: "list-batch", spaceId: space, actorUserId: "owner", channelId: chA, limit: 50 });
    assert.deepEqual([cursor, connections.length], [null, 25]);
    const byP = new Map(connections.map((e) => [e.providerId, e]));
    assert.deepEqual(byP.get("p00").channelState.subscriptions.map(({ kind, source }) => ({ kind, source })), [{ kind: "repository", source: "p00:one" }, { kind: "repository", source: "p00:two" }]);
    assert.deepEqual([byP.get("p00").channelState.bound, byP.get("p01").channelState.bound], [true, false]);
    assert.deepEqual(byP.get("p23").channelState.subscriptions.map(({ source }) => source), ["p23:late"]);
    assert.deepEqual([byP.get("webhook").credentialFields, byP.get("p00").credentialFields], [["apiToken"], []]);
    assert.ok(queries <= 10, `expected <=10 queries, got ${queries}`);

    await sql("UPDATE data.app_connector_connections SET status='disconnected' WHERE space_id=$1 AND provider_id='webhook'", [space]);
    assert.deepEqual(await routes("webhook:owner-src"), []);
  });

  // Participant's Agent cannot use Space's connected apps once owner becomes participant.
  const fixture = await spaceSecretFixture();
  try {
    await addConnection((text, values) => fixture.client.query(text, values), fixture.ids.space, "webhook", "Webhook");
    await fixture.client.query(`UPDATE data.channels SET metadata_json=jsonb_build_object('intakeOf',$2::text) WHERE channel_id=$1`, [fixture.ids.channel, fixture.ids.owner]);
    const apps = new PostgresAppRepository(createAuthorityDatabase({ connectionString: process.env.XMATRIX_TEST_POSTGRES_URL, shardId: "shard-0", applicationName: "app-agent-owner-role", statementTimeoutMs: 5_000, transactionTimeoutMs: 10_000 }));
    const sub = (sourceRef) => apps.command({ commandId: randomUUID(), connectionId: `${fixture.ids.space}:webhook`, channelId: fixture.ids.channel, principal: { kind: "agent", id: fixture.ids.instance }, sourceKind: "repository", sourceRef, features: ["delivery"] }, "put-relation");
    assert.equal((await sub("webhook:member")).relation.channelId, fixture.ids.channel);
    await fixture.client.query("UPDATE data.space_members SET role='participant' WHERE space_id=$1 AND user_id=$2", [fixture.ids.space, fixture.ids.owner]);
    await assert.rejects(sub("webhook:participant"), (e) => e instanceof AppControlError && e.code === "channel_not_found");
  } finally {
    for (const table of ["app_source_relations", "app_connector_connections"]) await fixture.client.query(`DELETE FROM data.${table} WHERE space_id=$1`, [fixture.ids.space]);
    await fixture.close();
  }
});

integration("GitHub: catalog invalidation, subscription routes, installation links, metadataAppend, and imported PR subscriptions", async () => {
  const githubPolicy = {
    id: "github", name: "GitHub", authMode: "oauth", scopes: ["metadata:read", "issues:read"], secretRefs: [], capabilities: [],
    metadataFields: APP_CONNECTOR_PROVIDER_MANIFESTS.find((p) => p.id === "github").connectionMetadata.map((f) => f.id),
  };
  await withDatabasePair(async ({ sql, space }) => addConnection(sql, space, "github"), async (a, b) => {
    await a.sql("UPDATE data.app_connector_connections SET metadata_json=$2 WHERE space_id=$1 AND provider_id='github'", [a.space, { installationIds: ["777"] }]);
    await b.sql("UPDATE data.app_connector_connections SET metadata_json=$2 WHERE space_id=$1 AND provider_id='github'", [b.space, { installationId: "777" }]);
    const invalidate = (installationId = "777", limit = 1000) => a.apps.invalidateGitHubRepositoryCatalog({ requestId: randomUUID(), installationId, limit });
    const rows = async () => (await a.sql("SELECT * FROM data.app_connector_connections WHERE space_id=ANY($1::text[]) ORDER BY connection_id", [[a.space, b.space]])).rows;
    const before = await rows();
    assert.deepEqual(await invalidate("888"), []);
    await assert.rejects(invalidate("777", 1), /exceeds its bound/);
    assert.deepEqual(await rows(), before);
    assert.deepEqual((await invalidate()).sort(), [a.space, b.space].sort());
    const after = await rows();
    for (let i = 0; i < before.length; i++) {
      assert.deepEqual(after[i], { ...before[i], version: String(Number(before[i].version) + (before[i].provider_id === "github" ? 1 : 0)) });
    }
    await b.sql("UPDATE data.app_connector_connections SET metadata_json=$2 WHERE space_id=$1 AND provider_id='github'", [b.space, { installationIds: ["888"] }]);
    assert.deepEqual(await invalidate(), [a.space]);
    await a.sql("UPDATE data.app_connector_connections SET status='disconnected' WHERE space_id=$1 AND provider_id='github'", [a.space]);
    assert.deepEqual(await invalidate(), []);
    await assert.rejects(invalidate("not-an-installation"), /Invalid GitHub catalog/);
  });

  await withDatabase(async ({ sql, space, apps }) => {
    await addConnection(sql, space, "github");
    await sql(`UPDATE data.app_connector_connections SET metadata_json='{"installationId":"42"}' WHERE connection_id=$1`, [`${space}:github`]);
    await sql(`INSERT INTO data.space_members (space_id,user_id,role,version,created_at,updated_at) VALUES ($1,'viewer','viewer',1,$2,$2)`, [space, at]);
    const sourceRef = "github:issue:acme/app#7";
    for (const [name, creator, mode] of [["owner", "owner", "closed"], ["member", "member", "open"], ["legacy", "agent:retired", "open"], ["viewer", "viewer", "open"], ["private", "member", "closed"]]) {
      const cid = await addChannel(sql, space, name, { mode });
      await addRelation(sql, space, { relationId: `${space}:rel:${name}`, providerId: "github", channelId: cid, sourceKind: "issue", sourceRef, features: ["pulls"], createdBy: creator });
    }
    const creators = async () => (await apps.githubSubscriptionRoutes({ requestId: randomUUID(), installationId: "42", sourceRefs: [sourceRef], feature: "pulls", limit: 20 })).map((r) => r.authorityRootUserId).sort();
    const subscribed = (id) => apps.githubSubscribedSources({ requestId: randomUUID(), installationId: id, limit: 100 });
    assert.deepEqual(await creators(), ["member", "owner"]);
    assert.deepEqual(await subscribed("42"), [{ sourceKind: "issue", sourceRef, feature: "pulls" }]);
    assert.deepEqual(await subscribed("43"), []);
    await sql("DELETE FROM data.space_members WHERE space_id=$1 AND user_id='member'", [space]);
    assert.deepEqual(await creators(), ["owner"]);
    await sql(`INSERT INTO data.space_deletions(space_id,space_name,owner_user_id,requested_at,purge_after,state,members_json,automations_json,version,updated_at)
      VALUES($1,'test','owner',$2,$2::timestamptz+interval '1 day','scheduled','[]','[]',1,$2)`, [space, at]);
    try { assert.deepEqual(await creators(), []); }
    finally { await sql("DELETE FROM data.space_deletions WHERE space_id=$1", [space]); }
    assert.deepEqual(await subscribed("42"), [{ sourceKind: "issue", sourceRef, feature: "pulls" }]);
    assert.equal((await sql("SELECT count(*)::int AS n FROM data.app_source_relations WHERE space_id=$1", [space])).rows[0].n, 5);

    // Imported PR subscription update + idempotent removal.
    const nowIso = new Date().toISOString();
    const prCid = await addChannel(sql, space, "pr");
    const relId = `${space}:imports-source:opaque-pr`;
    await addRelation(sql, space, { relationId: relId, providerId: "github", channelId: prCid, sourceKind: "issue", sourceRef, features: ["pulls"], createdBy: "owner", timestamp: nowIso });
    const updated = await apps.command({ commandId: `resub-${space}`, connectionId: `${space}:github`, channelId: prCid, sourceKind: "issue", sourceRef, features: ["pulls", "checks"], principal: { kind: "user", id: "owner" }, at: nowIso }, "put-relation");
    assert.deepEqual([updated.relation.id, updated.relation.version, updated.githubInstallations], [relId, 2, ["42"]]);
    const prRoute = (await apps.githubSubscriptionRoutes({ requestId: `route-${space}`, installationId: "42", sourceRefs: [sourceRef], feature: "pulls", limit: 100 })).find((v) => v.channelId === prCid);
    assert.equal(prRoute?.relationId, relId);
    await assert.rejects(apps.command({ commandId: `unauth-${space}`, relationId: relId, principal: { kind: "user", id: "outsider" }, at: nowIso }, "remove-relation"), (e) => e.code === "channel_not_found");
    const rmIn = { commandId: `rm-${space}`, relationId: relId, principal: { kind: "user", id: "owner" }, at: nowIso };
    assert.equal((await apps.command(rmIn, "remove-relation")).ok, true);
    assert.equal((await apps.command(rmIn, "remove-relation")).reused, true);
    assert.equal((await sql("SELECT relation_id FROM data.app_source_relations WHERE channel_id=$1", [prCid])).rows.length, 0);

    // Installation link recording (>100 pagination) & metadataAppend concurrency.
    const upsert = (body, cmd = randomUUID()) => apps.upsert({ commandId: cmd, spaceId: space, actorUserId: "owner", provider: githubPolicy, body, at });
    await assert.rejects(upsert({ metadata: { commentWriteChannelId: "chan-1" } }), (e) => e.status === 400 && e.code === "invalid_app_request");
    await upsert({ status: "configured", authMode: "oauth", metadata: { installationId: "111", repository: "org/repo", actionsWorkflowIds: ["production-release-request.yml"] } });
    const second = await upsert({ status: "configured", metadataAppend: { installationIds: "222" } });
    assert.deepEqual(second.connection.metadata, { installationId: "111", installationIds: ["222"], repository: "org/repo", actionsWorkflowIds: ["production-release-request.yml"] });
    await Promise.all([upsert({ metadataAppend: { installationIds: "333" } }), upsert({ metadataAppend: { installationIds: "444" } })]);
    const repeated = await upsert({ status: "configured", metadataAppend: { installationIds: "222" } });
    assert.deepEqual([...repeated.connection.metadata.installationIds].sort(), ["222", "333", "444"]);
    await assert.rejects(upsert({ metadataAppend: { notAField: "1" } }), (e) => e.status === 400);
    await assert.rejects(upsert({ metadataAppend: { repository: "x/y" } }), (e) => e.status === 400);

    await upsert({ status: "configured", authMode: "oauth", metadata: { installationIds: ["111", "222"] } });
    const record = (actor, installationIds, githubUserId = 77) => apps.recordGitHubInstallationLinks({ requestId: randomUUID(), spaceId: space, actorUserId: actor, githubUserId, installationIds, at });
    const current = async () => (await apps.getConnection({ requestId: randomUUID(), connectionId: `${space}:github`, actorUserId: "owner" })).connection;
    await assert.rejects(record("member", ["111"]), (e) => e.code === "space_not_found");
    assert.deepEqual((await current()).githubLinks, []);
    assert.deepEqual((await record("owner", ["111", "333"])).recorded, ["111"]);
    assert.deepEqual((await current()).githubLinks, [{ installationId: "111", githubUserId: 77 }]);
    const confirmed = await current();
    await record("owner", ["111"]);
    assert.equal((await current()).version, confirmed.version + 1);
    const renewed = await current();
    await record("owner", ["333"]);
    assert.equal((await current()).version, renewed.version);
    await upsert({ metadata: { installationIds: ["222"] } });
    assert.deepEqual((await record("owner", ["222"], 88)).recorded, ["222"]);
    assert.deepEqual((await current()).githubLinks, [{ installationId: "222", githubUserId: 88 }]);
    const ids103 = Array.from({ length: 103 }, (_, i) => String(1000 + i));
    await upsert({ metadata: { installationIds: ids103.slice(0, 32) } });
    for (const id of ids103.slice(32)) await upsert({ metadataAppend: { installationIds: id } });
    for (let off = 0; off < ids103.length; off += 100) await record("owner", ids103.slice(off, off + 100));
    assert.deepEqual((await current()).githubLinks.map((l) => l.installationId), ids103);
  });
});

integration("OAuth bindings: Vercel, Slack workspace claims/uninstall/Space deletion, and Stripe multi-Space accounts", async () => {
  // Vercel binding, version fence, and retirement.
  const useVercel = ({ sql, space }) => sql(`UPDATE data.app_connector_connections SET connection_id=$1||':vercel',provider_id='vercel',provider_name='Vercel',auth_mode='oauth' WHERE space_id=$1`, [space]);
  const vercelIn = (space, id = "icfg_A", scope = "team_A") => ({
    requestId: randomUUID(), spaceId: space, providerId: "vercel", actorUserId: "owner", at,
    fields: { oauthToken: `fixture-${id}`, oauthConfigurationId: id, oauthAppClientId: "oac_app", oauthTeamId: scope },
    policy: { allowed: ["oauthToken", "oauthConfigurationId", "oauthAppClientId", "oauthTeamId"] },
    oauthInstallation: { appClientId: "oac_app", installationId: id, eventScopeId: scope },
  });
  const vercelConns = (apps, scope = "team_A", limit = 50) => apps.vercelEventConnections({ requestId: randomUUID(), appClientId: "oac_app", eventScopeId: scope, limit });
  await withDatabasePair(useVercel, async (a, b) => {
    const initial = vercelIn(a.space);
    await assert.rejects(a.credentials.put({ ...initial, actorUserId: "member" }), /Space not found/);
    await assert.rejects(a.credentials.put({ ...initial, oauthInstallation: { appClientId: "oac_app", installationId: "icfg_A" } }), /Invalid OAuth/);
    await a.credentials.put({ ...initial, oauthInstallation: undefined });
    await a.sql(`UPDATE data.app_connector_connections SET metadata_json='{"eventScopeId":"team_A","installationId":"icfg_A"}' WHERE space_id=$1`, [a.space]);
    assert.deepEqual(await vercelConns(a.apps), []);
    await a.credentials.put(initial);
    const [snap] = await vercelConns(a.apps);
    assert.deepEqual([snap.installationId, snap.credentialVersion], ["icfg_A", 2]);
    assert.deepEqual(await vercelConns(a.apps, "team_B"), []);
    const cid = await addChannel(a.sql, a.space, "a");
    await addRelation(a.sql, a.space, { relationId: `${a.space}:r1`, providerId: "vercel", channelId: cid, sourceRef: "vercel:test-app", features: ["succeeded"] });
    const binding = { providerId: "vercel", appClientId: "oac_app", installationId: snap.installationId, credentialVersion: snap.credentialVersion };
    const routes = (ob) => a.apps.connectorEventRoutes({ requestId: randomUUID(), connectionId: snap.connectionId, sourceRef: "vercel:test-app", limit: 10, oauthBinding: ob });
    assert.equal((await routes(binding)).length, 1);
    await assert.rejects(routes({ ...binding, credentialVersion: undefined }), /credential version/);
    await a.credentials.put(initial);
    assert.deepEqual(await routes(binding), []);

    await b.credentials.put(vercelIn(b.space));
    const retire = (ov = {}) => a.apps.retireVercelInstallation({ requestId: randomUUID(), appClientId: "oac_app", installationId: "icfg_A", eventScopeId: "team_A", at, limit: 50, ...ov });
    assert.deepEqual([await retire({ installationId: "icfg_old" }), await retire({ eventScopeId: "team_B" }), await retire({ appClientId: "other" })], [0, 0, 0]);
    await assert.rejects(retire({ limit: 1 }), /exceeds its bound/);
    assert.equal((await vercelConns(a.apps)).length, 2);
    const before = await a.credentials.resolve({ requestId: randomUUID(), spaceId: a.space, providerId: "vercel" });
    const verBefore = Number((await a.sql("SELECT version FROM data.app_connector_connections WHERE space_id=$1", [a.space])).rows[0].version);
    await b.credentials.put(vercelIn(b.space, "icfg_B", "team_B"));
    assert.deepEqual([await retire(), await retire()], [1, 0]);
    const after = await a.credentials.resolve({ requestId: randomUUID(), spaceId: a.space, providerId: "vercel" });
    assert.deepEqual([after.status, after.values], ["disconnected", before.values]);
    assert.equal(Number((await a.sql("SELECT version FROM data.app_connector_connections WHERE space_id=$1", [a.space])).rows[0].version), verBefore + 1);
    assert.deepEqual([(await vercelConns(a.apps, "team_B")).length, (await vercelConns(a.apps)).length], [1, 0]);
    await b.credentials.put({ ...vercelIn(b.space, "icfg_B", "team_B"), fields: { oauthToken: "manual" }, oauthInstallation: undefined });
    assert.deepEqual(await vercelConns(a.apps, "team_B"), []);
  });

  // Slack OAuth binding, workspace exclusivity, uninstall, concurrent callbacks, and Space deletion/restore/purge.
  const useSlack = ({ sql, space }) => sql(`UPDATE data.app_connector_connections SET connection_id=$1||':slack',provider_id='slack',provider_name='Slack',auth_mode='oauth' WHERE space_id=$1`, [space]);
  const slackPolicy = { allowed: ["botToken", "ingressKey", "signingSecret"], generated: ["ingressKey"] };
  const slackIn = (space, installationId = "T1") => ({
    requestId: randomUUID(), spaceId: space, providerId: "slack", actorUserId: "owner",
    fields: { botToken: `fixture-${installationId}` }, policy: slackPolicy,
    oauthInstallation: { appClientId: "app-1", installationId },
    initialize: { ingressKey: `fixture-key-${installationId}` }, at,
  });
  const readSlack = async (apps, extra = {}) => (await apps.oauthEventConnections({
    requestId: randomUUID(), providerId: "slack", appClientId: "app-1", installationId: "T1", limit: 50, eventAt: later, ...extra,
  })).map(({ connectionId, spaceId }) => ({ connectionId, spaceId }));

  await withDatabasePair(useSlack, async (a, b) => {
    await assert.rejects(a.credentials.put({ ...slackIn(a.space), actorUserId: "member" }), /Space not found/);
    assert.deepEqual(await readSlack(a.apps), []);
    await a.credentials.put(slackIn(a.space));
    const expected = [{ connectionId: `${a.space}:slack`, spaceId: a.space }];
    assert.deepEqual(await readSlack(a.apps), expected);
    assert.deepEqual((await a.apps.oauthEventConnections({ requestId: randomUUID(), providerId: "slack", appClientId: "app-1", installationId: "T1", limit: 50, eventAt: later })).map((r) => r.credentialVersion), [1]);
    assert.deepEqual([await readSlack(a.apps, { eventAt: undefined }), await readSlack(a.apps, { eventAt: "2026-10-01T00:00:00.000Z" }), await readSlack(a.apps, { eventAt: at })], [[], [], expected]);

    // Refresh, reauth, manual edit clears bot, generated field keeps grant.
    const readA = () => a.credentials.resolve({ requestId: randomUUID(), spaceId: a.space, providerId: "slack" });
    const before = await readA();
    await assert.rejects(a.credentials.put({ ...slackIn(a.space, "T2"), fields: { invalidField: "bad" } }), /Unsupported/);
    await a.credentials.put({ ...slackIn(a.space), oauthInstallation: undefined, initialize: undefined, asHub: true, expectedVersion: before.version, actorUserId: "hub:oauth-refresh", fields: { botToken: "refreshed" } });
    assert.deepEqual(await readSlack(a.apps), expected);
    await assert.rejects(a.credentials.put({ ...slackIn(a.space), oauthInstallation: undefined, asHub: true, expectedVersion: before.version, fields: { botToken: "stale" } }), /changed during refresh/);
    await a.credentials.put(slackIn(a.space, "T2"));
    assert.deepEqual([await readSlack(a.apps), (await readA()).values.ingressKey], [[], before.values.ingressKey]);
    await a.credentials.put({ ...slackIn(a.space), oauthInstallation: undefined, initialize: undefined, fields: { signingSecret: "manual-sig" } });
    const manual = await readA();
    assert.deepEqual([manual.oauthGrant, manual.values.botToken, manual.values.signingSecret, manual.values.ingressKey], [undefined, undefined, "manual-sig", before.values.ingressKey]);
    await a.credentials.put(slackIn(a.space));
    const bound = await readA();
    await a.credentials.put({ ...slackIn(a.space), oauthInstallation: undefined, initialize: undefined, fields: { ingressKey: "regen-key" } });
    assert.deepEqual((await readA()).oauthGrant, bound.oauthGrant);

    // Subscription route eventAt & workspace fencing.
    const cid = await addChannel(a.sql, a.space, "a");
    await addRelation(a.sql, a.space, { relationId: `${a.space}:r1`, providerId: "slack", channelId: cid, sourceRef: "slack:c1", features: ["messages"] });
    const sRoutes = (eventAt) => a.apps.connectorEventRoutes({ requestId: randomUUID(), connectionId: `${a.space}:slack`, sourceRef: "slack:c1", limit: 10, oauthBinding: { providerId: "slack", appClientId: "app-1", installationId: "T1", eventAt } });
    assert.deepEqual([(await sRoutes(later)).length, await sRoutes("2026-10-01T00:00:00.000Z"), await sRoutes(undefined)], [1, [], []]);

    // Exclusivity, contested claims, overflow, and verified uninstall/revoke.
    await b.credentials.put(slackIn(b.space, "T2"));
    assert.deepEqual([await readSlack(a.apps, { providerId: "linear" }), await readSlack(a.apps, { appClientId: "retired-app" })], [[], []]);
    await b.sql(`UPDATE data.app_connector_connections SET metadata_json='{"installationId":"T1"}' WHERE space_id=$1`, [b.space]);
    assert.deepEqual(await readSlack(a.apps), expected);
    await assert.rejects(b.credentials.put(slackIn(b.space)), (e) => e.code === "workspace_connected_elsewhere");
    for (const st of ["error", "disconnected"]) {
      await a.sql("UPDATE data.app_connector_connections SET status=$2 WHERE space_id=$1", [a.space, st]);
      await assert.rejects(b.credentials.put(slackIn(b.space)), (e) => e.code === "workspace_connected_elsewhere");
      assert.deepEqual(await readSlack(a.apps), []);
    }
    await a.sql("DELETE FROM data.app_slack_workspace_claims WHERE app_client_id='app-1'");
    await b.credentials.put(slackIn(b.space));
    assert.deepEqual(await readSlack(a.apps), [{ connectionId: `${b.space}:slack`, spaceId: b.space }]);
    await a.sql("UPDATE data.app_connector_connections SET status='configured' WHERE space_id=$1", [a.space]);
    await a.sql("UPDATE data.app_slack_workspace_claims SET space_id=NULL WHERE app_client_id='app-1'");
    assert.deepEqual(await readSlack(a.apps), []);
    const shared = async (repo, id) => (await repo.resolve({ requestId: randomUUID(), spaceId: id, providerId: "slack" })).oauthGrant.workspaceShared;
    assert.deepEqual([await shared(a.credentials, a.space), await shared(b.credentials, b.space)], [true, true]);
    await a.credentials.put({ ...slackIn(a.space), oauthInstallation: undefined, initialize: undefined, fields: { ingressKey: "regen-2" } });
    assert.equal(await shared(a.credentials, a.space), true);
    await b.sql("UPDATE data.app_slack_workspace_claims SET space_id=$1 WHERE app_client_id='app-1'", [b.space]);
    await b.sql("UPDATE data.app_connector_oauth_installations SET grant_generation=NULL WHERE space_id=$1", [b.space]);
    assert.deepEqual([await shared(a.credentials, a.space), await shared(b.credentials, b.space)], [true, false]);
    await assert.rejects(readSlack(a.apps, { limit: 1 }), /exceeds its bound/);

    // Retire via uninstall vs tokens_revoked + delayed eventAt fencing.
    const retire = (ov = {}) => a.apps.retireSlackWorkspace({ requestId: randomUUID(), appClientId: "app-1", installationId: "T1", at, eventAt: "2026-10-03T00:00:00.000Z", limit: 50, uninstalled: true, ...ov });
    assert.deepEqual([await retire({ installationId: "T9" }), await retire({ appClientId: "other" }), await retire({ eventAt: "2026-10-01T00:00:00.000Z" })], [0, 0, 0]);
    assert.equal(await retire({ uninstalled: false }), 1);
    assert.deepEqual(await readSlack(a.apps), []);
    await assert.rejects(a.credentials.put(slackIn(a.space)), (e) => e.code === "workspace_connected_elsewhere");
    await b.credentials.put({ ...slackIn(b.space), at: "2026-10-04T00:00:00.000Z" });
    assert.equal(await retire({ eventAt: "2026-10-03T12:00:00.000Z" }), 0);
    assert.deepEqual([await retire({ eventAt: "2026-10-05T00:00:00.000Z" }), await retire({ eventAt: "2026-10-05T00:00:00.000Z" })], [1, 0]);

    // Concurrent Connects across two Spaces bind exactly one; concurrent callbacks in one Space stay consistent.
    const raced = await Promise.allSettled([a.credentials.put(slackIn(a.space)), b.credentials.put(slackIn(b.space))]);
    assert.equal(raced.filter((r) => r.status === "fulfilled").length, 1);
    assert.equal(raced.find((r) => r.status === "rejected").reason.code, "workspace_connected_elsewhere");
    await Promise.all(["T3", "T4"].map((t) => a.credentials.put(slackIn(a.space, t))));
    const instRow = (await a.sql("SELECT * FROM data.app_connector_oauth_installations WHERE space_id=$1", [a.space])).rows[0];
    const resolvedA = await readA();
    assert.deepEqual([resolvedA.values.botToken, resolvedA.version], [`fixture-${instRow.installation_id}`, Number(instRow.credential_version)]);
  });

  // Scheduled Space deletion blocks Slack delivery, restore resumes, purge leaves other Space intact.
  await withDatabasePair(useSlack, async (a, b) => {
    await a.sql(`INSERT INTO control.postgres_shards (shard_id,state,capacity_class,created_at,updated_at) VALUES ('shard-0','active','test',now(),now()) ON CONFLICT DO NOTHING`);
    await a.sql("DELETE FROM data.space_members WHERE space_id=$1", [a.space]);
    await b.sql("DELETE FROM data.space_members WHERE space_id=$1", [b.space]);
    const spaces = new PostgresSpaceControlRepository(a.database, "shard-0");
    for (const id of [a.space, b.space]) await spaces.createSpace({ requestId: `create-${id}`, commandId: `create-${id}`, spaceId: id, ownerUserId: "owner", name: "OAuth del", metadata: { joinPolicy: "open" } });
    await a.credentials.put(slackIn(a.space));
    const ids = async () => (await readSlack(a.apps)).map((r) => r.spaceId).sort();
    assert.deepEqual(await ids(), [a.space]);
    const remove = () => spaces.mutateSpace({ requestId: randomUUID(), commandId: randomUUID(), actorUserId: "owner", at: new Date().toISOString(), kind: "space_delete", spaceId: a.space });
    await remove();
    assert.deepEqual(await ids(), []);
    await spaces.restoreSpace({ requestId: randomUUID(), commandId: randomUUID(), actorUserId: "owner", spaceId: a.space, at: new Date().toISOString() });
    assert.deepEqual(await ids(), [a.space]);
    const again = await remove();
    await assert.rejects(b.credentials.put(slackIn(b.space)), (e) => e.code === "workspace_connected_elsewhere");
    assert.equal(await a.apps.retireSlackWorkspace({ requestId: randomUUID(), appClientId: "app-1", installationId: "T1", at, eventAt: new Date(Date.now() + 60_000).toISOString(), limit: 50, uninstalled: true }), 1);
    await b.credentials.put(slackIn(b.space));
    const due = new Date(Date.parse(again.deletion.purgeAfter) + 1000).toISOString();
    let status;
    for (let g = 0; g < 500; g++) {
      const step = await spaces.purgeSpaceStep({ requestId: randomUUID(), spaceId: a.space, now: due });
      status = step.status;
      if (status === "objects") await spaces.recordSpacePurgeObjects({ requestId: randomUUID(), spaceId: a.space, cursor: step.cursor, exhausted: step.exhausted, deleted: step.objectKeys.length, now: due });
      else if (status !== "rows") break;
    }
    assert.deepEqual([status, await ids()], ["completed", [b.space]]);
    assert.equal((await a.sql("SELECT count(*)::int AS n FROM data.app_connector_oauth_installations WHERE space_id=$1", [a.space])).rows[0].n, 0);
  });

  // Stripe multi-Space bindings, grantGeneration routing, and eventAt retirement.
  const useStripe = ({ sql, space }) => sql(`UPDATE data.app_connector_connections SET connection_id=$1||':stripe',provider_id='stripe',provider_name='Stripe',auth_mode='oauth' WHERE space_id=$1 AND provider_id='webhook'`, [space]);
  await withDatabasePair(useStripe, async (a, b) => {
    const accounts = new PostgresStripeAccountRepository(a.database, material);
    const connect = async (ctx, accountId = "acct_fixtureA") => {
      const p = (await ctx.sql("SELECT version,search_rank_sequence FROM data.app_connector_connections WHERE connection_id=$1", [`${ctx.space}:stripe`])).rows[0];
      await accounts.connect({
        spaceId: ctx.space, actorUserId: "owner", snapshot: { connectionVersion: Number(p.version), connectionGeneration: p.search_rank_sequence },
        grant: { accountId, appClientId: "ca_fixture", generation: randomUUID(), name: accountId, authorizedAt: at, accessToken: "tok", refreshToken: "ref", expiresAt: Date.now() + 3600000 },
      });
    };
    await connect(a); await connect(b); await connect(a, "acct_otherMerchant");
    const routed = () => accounts.eventConnections({ appClientId: "ca_fixture", accountId: "acct_fixtureA", limit: 50 });
    assert.deepEqual((await routed()).map((r) => r.spaceId).sort(), [a.space, b.space].sort());
    const cid = await addChannel(a.sql, a.space, "stripe-events");
    await addRelation(a.sql, a.space, { relationId: `${a.space}:stripe-route`, providerId: "stripe", channelId: cid, sourceRef: "stripe:invoice", features: ["events"] });
    const first = (await routed()).find((r) => r.spaceId === a.space);
    const second = (await accounts.eventConnections({ appClientId: "ca_fixture", accountId: "acct_otherMerchant", limit: 50 }))[0];
    const ch = (id, gen) => a.apps.connectorEventRoutes({ requestId: randomUUID(), connectionId: `${a.space}:stripe`, sourceRef: "stripe:invoice", limit: 50, oauthBinding: { providerId: "stripe", appClientId: "ca_fixture", installationId: id, grantGeneration: gen } });
    assert.deepEqual([(await ch("acct_fixtureA", first.grantGeneration)).length, await ch("acct_fixtureA", randomUUID()), await ch("acct_unknown", first.grantGeneration)], [1, [], []]);
    assert.deepEqual([
      await accounts.retireAccount({ appClientId: "ca_fixture", accountId: "acct_fixtureA", eventAt: "2026-10-01T00:00:00.000Z", limit: 50 }),
      await accounts.retireAccount({ appClientId: "ca_fixture", accountId: "acct_fixtureA", eventAt: "2026-10-03T00:00:00.000Z", limit: 50 }),
    ], [0, 2]);
    assert.deepEqual([await routed(), await ch("acct_fixtureA", first.grantGeneration), (await ch("acct_otherMerchant", second.grantGeneration)).length], [[], [], 1]);
    await a.apps.upsert({ commandId: randomUUID(), spaceId: a.space, actorUserId: "owner", at: new Date().toISOString(), provider: { id: "stripe", name: "Stripe", authMode: "oauth", scopes: [], secretRefs: [], capabilities: [], metadataFields: [] }, body: { status: "disconnected" } });
    assert.deepEqual((await accounts.list({ spaceId: a.space, actorUserId: "owner" })).accounts, []);
  });
});

const sentryApp = "aa111111-2222-3333-4444-555555555555";
const sentryInstall = "bb111111-2222-3333-4444-555555555555";
async function withSentry(run) {
  await withDatabase(async (ctx) => {
    await ctx.sql("UPDATE data.app_connector_connections SET connection_id=$2,provider_id='sentry',status='disconnected' WHERE space_id=$1", [ctx.space, `${ctx.space}:sentry`]);
    const installationId = randomUUID();
    const fields = {
      oauthToken: "native-access", oauthRefreshToken: "native-refresh", oauthExpiresAt: String(Date.now() + 28_800_000),
      oauthClientId: "sentry-client", oauthAppUuid: sentryApp, oauthAppSlug: "xmatrix", oauthInstallationId: installationId,
      oauthOrganization: "made-by-robot", oauthOrganizationId: "42", oauthScopes: "event:read event:write org:read project:read",
    };
    const nativePolicy = { allowed: [...Object.keys(fields), "apiToken", "ingressKey"] };
    const base = { requestId: randomUUID(), spaceId: ctx.space, providerId: "sentry", actorUserId: "owner", fields, policy: nativePolicy, at, oauthInstallation: { appClientId: fields.oauthClientId, installationId, eventScopeId: sentryApp } };
    const snapshot = () => ctx.credentials.beginSentryInstallation({ requestId: randomUUID(), spaceId: ctx.space, actorUserId: "owner", installation: base.oauthInstallation });
    const install = async (ov = {}) => ctx.credentials.put({ ...base, requestId: randomUUID(), verifiedInstallation: Object.hasOwn(ov, "verifiedInstallation") ? ov.verifiedInstallation : await snapshot(), ...ov });
    const connectionRow = async () => (await ctx.sql("SELECT * FROM data.app_connector_connections WHERE space_id=$1", [ctx.space])).rows[0];
    try { await run({ ...ctx, fields, nativePolicy, base, snapshot, install, connectionRow, installationId }); }
    finally { await ctx.sql("DELETE FROM data.app_sentry_installation_lifecycle WHERE installation_uuid=$1::uuid", [installationId]); }
  });
}

integration("Sentry & Discord installation lifecycle, CAS fencing, retirement, and migration constraints", async () => {
  // Sentry activation, refresh, human retirement, initializeOnly, rollback, and CHECK constraints.
  await withSentry(async ({ sql, space, database, apps, credentials, fields, nativePolicy, base, snapshot, install, connectionRow, installationId }) => {
    await credentials.put({ requestId: "old-manual", spaceId: space, providerId: "sentry", actorUserId: "owner", fields: { apiToken: "old-manual-secret" }, policy: nativePolicy, at });
    for (const ov of [
      { verifiedInstallation: undefined }, { oauthInstallation: { appClientId: "other", installationId: sentryInstall, eventScopeId: sentryApp } },
      { fields: { ...fields, oauthRefreshToken: null } }, { fields: { ...fields, oauthAppSlug: null } }, { asHub: true },
      { fields: { ...fields, oauthScopes: "org:read" } }, { fields: { ...fields, oauthScopes: `${fields.oauthScopes} org:write` } },
      { fields: { ...fields, oauthScopes: "event:read event:write org:read org:read" } },
      ...fields.oauthScopes.split(" ").map((m) => ({ fields: { ...fields, oauthScopes: fields.oauthScopes.split(" ").filter((s) => s !== m).join(" ") } })),
    ]) await assert.rejects(install(ov), (e) => e.status === 400);

    const before = await snapshot();
    const res = await install({ verifiedInstallation: before });
    assert.ok(res.credentialFields.includes("oauthInstallationId") && !res.credentialFields.includes("apiToken"));
    const resolved = await credentials.resolve({ requestId: "read", spaceId: space, providerId: "sentry" });
    assert.deepEqual([resolved.values, resolved.status], [fields, "configured"]);
    assert.equal(Number((await connectionRow()).version), before.connectionVersion + 1);
    const binding = (await sql("SELECT * FROM data.app_connector_oauth_installations WHERE space_id=$1", [space])).rows[0];
    assert.deepEqual([binding.installation_id, binding.event_scope_id, Number(binding.credential_version)], [installationId, sentryApp, resolved.version]);
    assert.match(binding.grant_generation, /^[a-f0-9-]{36}$/u);
    assert.doesNotMatch(JSON.stringify((await sql("SELECT * FROM data.app_connector_credentials WHERE space_id=$1", [space])).rows[0]), /native-access|native-refresh|old-manual-secret/u);

    // initializeOnly upsert preserves configured grant.
    const initIn = { commandId: `init-${space}`, spaceId: space, actorUserId: "owner", at: new Date().toISOString(), provider: { id: "sentry", name: "Sentry", authMode: "oauth", scopes: [], secretRefs: [], capabilities: [], metadataFields: [] }, body: { initializeOnly: true, status: "disconnected" } };
    assert.equal((await apps.upsert(initIn)).connection.status, "configured");
    assert.equal((await apps.upsert(initIn)).reused, true);
    await assert.rejects(apps.upsert({ ...initIn, commandId: `${initIn.commandId}-m`, actorUserId: "member" }), (e) => e.status === 404);
    await assert.rejects(apps.upsert({ ...initIn, commandId: `${initIn.commandId}-b`, body: { initializeOnly: "true" } }), (e) => e.status === 400);

    // Failed binding write rolls back; CHECK constraints reject malformed UUIDs.
    const snapFail = await snapshot();
    const failRepo = new PostgresAppCredentialRepository({
      cacheMode: "disabled",
      transaction: (ctx, op) => database.transaction(ctx, (tx) => op({ ...tx, query: (q) => q.name === "app_oauth_installation_bind_v3" ? Promise.reject(new Error("injected binding failure")) : tx.query(q) })),
    }, material);
    await assert.rejects(failRepo.put({ ...base, verifiedInstallation: snapFail, fields: { ...fields, oauthToken: "rep" } }), /injected binding failure/u);
    assert.equal((await credentials.resolve({ requestId: "after-fail", spaceId: space, providerId: "sentry" })).values.oauthToken, "native-access");
    for (const bad of [null, "team_vercel", "not-a-uuid", sentryApp.toUpperCase()]) {
      await assert.rejects(sql("UPDATE data.app_connector_oauth_installations SET event_scope_id=$2 WHERE space_id=$1", [space, bad]), (e) => e.code === "23514");
    }
    await assert.rejects(sql("UPDATE data.app_connector_oauth_installations SET installation_id='arbitrary' WHERE space_id=$1", [space]), (e) => e.code === "23514");

    // Server refresh preserves binding; human edit retires it.
    const origVer = Number((await connectionRow()).version);
    const snapRef = await snapshot();
    const old = await credentials.resolve({ requestId: "pre-rot", spaceId: space, providerId: "sentry" });
    await credentials.put({ requestId: "rot", spaceId: space, providerId: "sentry", actorUserId: "owner", asHub: true, expectedVersion: old.version, fields: { oauthToken: "rotated-access", oauthRefreshToken: "rotated-refresh" }, policy: nativePolicy, at });
    assert.equal(Number((await connectionRow()).version), origVer);
    await assert.rejects(install({ verifiedInstallation: snapRef }), (e) => e.status === 409);
    await credentials.put({ requestId: "human", spaceId: space, providerId: "sentry", actorUserId: "owner", fields: { apiToken: "manual" }, policy: nativePolicy, at });
    assert.equal((await sql("SELECT count(*)::int n FROM data.app_connector_oauth_installations WHERE space_id=$1", [space])).rows[0].n, 0);
  });

  // Sentry CAS conflicts (reconnect/edit/clear/delete-recreate), parallel completion, admin revocation, attempts, retirement & batch=1.
  for (const change of ["reconnect", "credential-edit", "write-clear", "delete-recreate"]) {
    await withSentry(async ({ sql, space, apps, credentials, nativePolicy, install, snapshot, connectionRow }) => {
      const original = await snapshot();
      if (change === "delete-recreate") {
        await sql("DELETE FROM data.app_connector_connections WHERE space_id=$1", [space]);
        await apps.upsert({ commandId: `recreate-${space}`, spaceId: space, actorUserId: "owner", at, provider: { id: "sentry", name: "Sentry", authMode: "oauth", scopes: [], secretRefs: [], capabilities: [], metadataFields: [] }, body: { status: "disconnected", initializeOnly: true } });
        const rep = await credentials.installationSnapshot({ requestId: "rep", spaceId: space, actorUserId: "owner" });
        assert.notEqual(rep.connectionGeneration, original.connectionGeneration);
      } else if (change === "reconnect") {
        await sql("UPDATE data.app_connector_connections SET version=version+1,status='disconnected' WHERE space_id=$1", [space]);
      } else {
        await credentials.put({ requestId: "cw", spaceId: space, providerId: "sentry", actorUserId: "owner", fields: { apiToken: "new-manual" }, policy: nativePolicy, at });
        if (change === "write-clear") await credentials.put({ requestId: "cc", spaceId: space, providerId: "sentry", actorUserId: "owner", fields: { apiToken: null }, policy: nativePolicy, at });
      }
      const before = await connectionRow();
      await assert.rejects(install({ verifiedInstallation: original }), (e) => e.status === 409);
      assert.equal(Number((await connectionRow()).version), Number(before.version));
    });
  }
  await withSentry(async ({ install, snapshot, connectionRow }) => {
    const orig = await snapshot();
    const res = await Promise.allSettled([install({ verifiedInstallation: orig }), install({ verifiedInstallation: orig })]);
    assert.equal(res.filter((r) => r.status === "fulfilled").length, 1);
    assert.equal(res.find((r) => r.status === "rejected").reason.status, 409);
    assert.equal(Number((await connectionRow()).version), orig.connectionVersion + 1);
  });
  for (const cond of ["member", "deleted-member", "deletion"]) {
    await withSentry(async ({ sql, space, install, snapshot }) => {
      const orig = await snapshot();
      if (cond === "member") await sql("UPDATE data.space_members SET role='member' WHERE space_id=$1 AND user_id='owner'", [space]);
      if (cond === "deleted-member") await sql("DELETE FROM data.space_members WHERE space_id=$1 AND user_id='owner'", [space]);
      if (cond === "deletion") await sql(`INSERT INTO data.space_deletions(space_id,space_name,owner_user_id,requested_at,purge_after,state,members_json,automations_json,version,updated_at) VALUES($1,'test','owner',$2,$2::timestamptz+interval '1 day','scheduled','[]','[]',1,$2)`, [space, at]);
      try { await assert.rejects(install({ verifiedInstallation: orig }), (e) => e.status === 404); }
      finally { await sql("DELETE FROM data.space_deletions WHERE space_id=$1", [space]); }
    });
  }
  for (const timing of ["before", "during", "after"]) {
    await withSentry(async ({ credentials, base, installationId, snapshot, install, connectionRow, space, sql }) => {
      const retire = () => credentials.retireSentryInstallation({ requestId: randomUUID(), appClientId: base.oauthInstallation.appClientId, appUuid: sentryApp, installationId, at, limit: 50 });
      const proof = timing === "before" ? null : await snapshot();
      if (timing === "after") await install({ verifiedInstallation: proof });
      assert.deepEqual([await retire(), await retire()], [timing === "after" ? 1 : 0, 0]);
      if (proof) await assert.rejects(install({ verifiedInstallation: proof }), (e) => e.status === 409);
      await assert.rejects(snapshot(), (e) => e.code === "installation_retired");
      assert.equal((await connectionRow()).status, "disconnected");
      assert.equal(await credentials.resolve({ requestId: "ret", spaceId: space, providerId: "sentry" }), null);
      const state = (await sql("SELECT * FROM data.app_sentry_installation_lifecycle WHERE installation_uuid=$1::uuid", [installationId])).rows[0];
      assert.ok(state.attempt_id === null && state.retired_at);
    });
  }
  await withSentry(async (first) => {
    // Attempt expiry, mismatched attemptId, token expiry bounds, single-use, cross-Space rejection, and expired-retirement cleanup.
    let proof = await first.snapshot();
    await first.sql("UPDATE data.app_sentry_installation_lifecycle SET attempt_expires_at=statement_timestamp()-interval '1 second' WHERE installation_uuid=$1::uuid", [first.installationId]);
    await assert.rejects(first.install({ verifiedInstallation: proof }), (e) => e.status === 409);
    proof = await first.snapshot();
    await assert.rejects(first.install({ verifiedInstallation: { ...proof, attemptId: randomUUID() } }), (e) => e.status === 409);
    await assert.rejects(first.install({ verifiedInstallation: proof, fields: { ...first.fields, oauthExpiresAt: String(Date.now() - 1000) } }), (e) => e.status === 409);
    await assert.rejects(first.install({ verifiedInstallation: proof, fields: { ...first.fields, oauthExpiresAt: String(Date.now() + 172800000) } }), (e) => e.status === 409);
    await first.install({ verifiedInstallation: proof });
    await assert.rejects(first.install({ verifiedInstallation: proof }), (e) => e.status === 409);

    // Concurrent completion + retirement + rollback + replacement UUID + batch=1 across 2 Spaces.
    await withSentry(async (second) => {
      const sp = await second.snapshot();
      const [comp, ret] = await Promise.allSettled([
        second.install({ verifiedInstallation: sp }),
        second.credentials.retireSentryInstallation({ requestId: randomUUID(), appClientId: second.base.oauthInstallation.appClientId, appUuid: sentryApp, installationId: second.installationId, at, limit: 50 }),
      ]);
      assert.equal(ret.status, "fulfilled");
      if (comp.status === "rejected") assert.equal(comp.reason.status, 409);
      assert.equal((await second.connectionRow()).status, "disconnected");
      await second.sql("UPDATE data.app_sentry_installation_lifecycle SET expires_at=statement_timestamp()-interval '1 second' WHERE installation_uuid=$1::uuid", [second.installationId]);
      const fresh = await second.snapshot();
      await assert.rejects(second.install({ verifiedInstallation: sp }), (e) => e.status === 409);
      await second.install({ verifiedInstallation: fresh });

      // Cross-Space proof rejection & batch-1 retirement across both Spaces sharing first's binding.
      const sharedProof = await second.credentials.beginSentryInstallation({ requestId: "shared", spaceId: second.space, actorUserId: "owner", installation: first.base.oauthInstallation });
      await second.install({ verifiedInstallation: sharedProof, oauthInstallation: first.base.oauthInstallation, fields: { ...second.fields, oauthInstallationId: first.installationId } });
      const failRet = new PostgresAppCredentialRepository({
        cacheMode: "disabled",
        transaction: (ctx, op) => first.database.transaction(ctx, (tx) => op({ ...tx, query: (q) => q.name === "app_sentry_retire_connection_v1" ? Promise.reject(new Error("injected retirement failure")) : tx.query(q) })),
      }, material);
      await assert.rejects(failRet.retireSentryInstallation({ requestId: randomUUID(), appClientId: first.base.oauthInstallation.appClientId, appUuid: sentryApp, installationId: first.installationId, at, limit: 50 }), /injected retirement failure/u);
      assert.equal(await first.credentials.retireSentryInstallation({ requestId: randomUUID(), appClientId: first.base.oauthInstallation.appClientId, appUuid: sentryApp, installationId: first.installationId, at, limit: 1 }), 2);
      assert.deepEqual([(await first.connectionRow()).status, (await second.connectionRow()).status], ["disconnected", "disconnected"]);
    });
  });

  // Discord callbacks, CAS fencing, manual edits, and admin revocation.
  const discordFields = { oauthToken: "fixture-user-access", oauthRefreshToken: "fixture-user-refresh", oauthExpiresAt: "1893456000000", oauthClientId: "123456789012345678", oauthGuildId: "223456789012345678", oauthUserId: "323456789012345678", oauthScopes: "bot identify", botToken: null };
  const discordPolicy = { allowed: Object.keys(discordFields) };
  const withDiscord = (run) => withDatabase(async (ctx) => {
    await ctx.sql("UPDATE data.app_connector_connections SET connection_id=$1||':discord',provider_id='discord',provider_name='Discord' WHERE space_id=$1", [ctx.space]);
    const snap = () => ctx.credentials.installationSnapshot({ requestId: randomUUID(), spaceId: ctx.space, providerId: "discord", actorUserId: "owner" });
    const inst = (orig) => ctx.credentials.put({ requestId: randomUUID(), spaceId: ctx.space, providerId: "discord", actorUserId: "owner", fields: discordFields, policy: discordPolicy, expectedInstallationSnapshot: orig, at });
    await run({ ...ctx, snap, inst });
  });
  await withDiscord(async ({ credentials, snap, inst, space, sql }) => {
    await assert.rejects(credentials.installationSnapshot({ requestId: "denied", spaceId: space, providerId: "discord", actorUserId: "member" }), (e) => e.status === 404);
    const orig = await snap();
    const raced = await Promise.allSettled([inst(orig), inst(orig)]);
    assert.equal(raced.filter((r) => r.status === "fulfilled").length, 1);
    assert.equal(raced.find((r) => r.status === "rejected").reason.status, 409);
    const native = await credentials.resolve({ requestId: "res", spaceId: space, providerId: "discord" });
    assert.deepEqual([native.values.oauthGuildId, native.values.botToken], [discordFields.oauthGuildId, undefined]);
    assert.doesNotMatch(JSON.stringify((await sql("SELECT * FROM data.app_connector_credentials WHERE space_id=$1", [space])).rows[0]), /fixture-user-access|223456789012345678/);
    await credentials.put({ requestId: "manual", spaceId: space, providerId: "discord", actorUserId: "owner", fields: { botToken: "own-bot" }, policy: discordPolicy, at });
    assert.deepEqual((await credentials.resolve({ requestId: "after", spaceId: space, providerId: "discord" })).values, { botToken: "own-bot" });
    await assert.rejects(credentials.put({ requestId: "stale-ref", spaceId: space, providerId: "discord", actorUserId: "hub:oauth-refresh", asHub: true, expectedVersion: native.version, fields: { oauthToken: "new" }, policy: discordPolicy, at }), (e) => e.status === 409);
    await assert.rejects(credentials.put({ requestId: "unbound", spaceId: space, providerId: "discord", actorUserId: "owner", fields: discordFields, policy: discordPolicy, at }), (e) => e.status === 400);
  });
  for (const mut of ["disconnect", "credential", "generation", "demote"]) {
    await withDiscord(async ({ credentials, snap, inst, sql, space }) => {
      const orig = await snap();
      if (mut === "disconnect") await sql("UPDATE data.app_connector_connections SET version=version+1,status='disconnected' WHERE space_id=$1", [space]);
      if (mut === "credential") {
        await credentials.put({ requestId: "m1", spaceId: space, providerId: "discord", actorUserId: "owner", fields: { botToken: "own-bot" }, policy: discordPolicy, at });
        await credentials.put({ requestId: "m2", spaceId: space, providerId: "discord", actorUserId: "owner", fields: { botToken: null }, policy: discordPolicy, at });
      }
      if (mut === "generation") await sql("UPDATE data.app_connector_connections SET search_rank_sequence=search_rank_sequence||':recreated' WHERE space_id=$1", [space]);
      if (mut === "demote") await sql("UPDATE data.space_members SET role='member',version=version+1 WHERE space_id=$1 AND user_id='owner'", [space]);
      await assert.rejects(inst(orig), (e) => e.status === (mut === "demote" ? 404 : 409));
    });
  }
});

integration("action approvals, X credential CAS, X per-account approval fencing, and durable X uploads / held requests", async () => {
  await withDatabase(async ({ sql, database, space, apps, credentials }) => {
    const requests = new PostgresAppActionRequestRepository(database, material);
    const policies = new PostgresAppPermissionRepository(database);
    const chApp = await addChannel(sql, space, "approval");

    // Generic action approval consume-once, encryption, expiry, account change, and admin revocation.
    const scope = { spaceId: space, channelId: chApp, actorUserId: "owner" };
    const payload = { messageId: "m1", senderKind: "user", statement: { target: "ops@example.test", text: "Private subject\nPrivate body" }, prepared: { to: "ops@example.test", subject: "Private subject", body: "Private body" }, preview: { to: "ops@example.test", body: "Private body" } };
    const create = { requestId: `approval:${space}`, connectionId: `${space}:webhook`, channelId: chApp, providerId: "webhook", actionId: "post", requestedBy: "owner", payload };
    const req = await requests.create(create);
    assert.equal((await requests.create(create)).requestId, req.requestId);
    assert.doesNotMatch(JSON.stringify((await sql("SELECT * FROM data.app_connector_action_requests WHERE request_id=$1", [req.requestId])).rows[0]), /Private body|ops@example/u);
    await assert.rejects(requests.create({ ...create, payload: { ...payload, preview: { body: "changed" } } }), /content changed/);
    await assert.rejects(requests.pending({ ...scope, actorUserId: "member" }), /Space admin/);
    assert.deepEqual((await requests.pending(scope))[0].preview, payload.preview);
    const decide = { ...scope, requestId: req.requestId, allow: true };
    await assert.rejects(requests.decide({ ...decide, actorUserId: "member" }), /Space admin/);
    await assert.rejects(requests.decide({ ...decide, channelId: "another" }), /not found/);
    const raced = await Promise.all([requests.decide(decide), requests.decide(decide)]);
    assert.equal(raced.filter((r) => r.claimed).length, 1);
    await requests.authorize(req.requestId, create.connectionId, chApp);
    await requests.settle(req.requestId, "completed");
    assert.equal((await requests.decide(decide)).claimed, false);
    await assert.rejects(requests.authorize(req.requestId, create.connectionId, chApp), /cannot execute/);
    assert.equal((await sql("SELECT encrypted_value_json FROM data.app_connector_action_requests WHERE request_id=$1", [req.requestId])).rows[0].encrypted_value_json, null);

    const denied = { ...create, requestId: `${create.requestId}:deny`, payload: { ...payload, messageId: "m2" } };
    await requests.create(denied);
    await requests.decide({ ...decide, requestId: denied.requestId, allow: false });
    assert.equal((await requests.decide({ ...decide, requestId: denied.requestId })).claimed, false);

    const changedReq = { ...create, requestId: `${create.requestId}:changed` };
    await requests.create(changedReq);
    await sql("UPDATE data.app_connector_connections SET search_rank_sequence=search_rank_sequence||'-reconnected' WHERE connection_id=$1", [create.connectionId]);
    await assert.rejects(requests.decide({ ...decide, requestId: changedReq.requestId }), /Connected account changed/);
    const expiredReq = { ...create, requestId: `${create.requestId}:expired` };
    await requests.create(expiredReq);
    await sql("UPDATE data.app_connector_action_requests SET created_at=now()-interval '2 days',expires_at=now()-interval '1 day' WHERE request_id=$1", [expiredReq.requestId]);
    await assert.rejects(requests.decide({ ...decide, requestId: expiredReq.requestId }), /expired/);
    const revokedReq = { ...create, requestId: `${create.requestId}:revoked` };
    await requests.create(revokedReq);
    await requests.decide({ ...decide, requestId: revokedReq.requestId });
    await sql("UPDATE data.space_members SET role='member' WHERE space_id=$1 AND user_id='owner'", [space]);
    await assert.rejects(requests.authorize(revokedReq.requestId, create.connectionId, chApp), /Space admin/);
    await sql("UPDATE data.space_members SET role='owner' WHERE space_id=$1 AND user_id='owner'", [space]);

    // X credential empty-snapshot race + Human CAS + disconnect/delete-recreate delayed refresh ABA.
    const xProv = { id: "x", name: "X", authMode: "oauth", scopes: [], secretRefs: [], capabilities: [], metadataFields: [] };
    const xIn = { spaceId: space, providerId: "x", actorUserId: "owner", policy: { allowed: ["accounts"] }, at };
    const cfgX = (name, status = "configured") => apps.upsert({ commandId: `${space}:${name}`, spaceId: space, actorUserId: "owner", provider: xProv, body: { status }, at });
    await cfgX("create-x");
    const readX = () => credentials.resolveForAdmin({ ...xIn, requestId: randomUUID() });
    const empty = await credentials.installationSnapshot({ ...xIn, requestId: "x-empty" });
    assert.deepEqual([empty.credentialVersion, await readX()], [0, null]);
    const expGrant = { version: empty.credentialVersion, connectionVersion: empty.connectionVersion, connectionGeneration: empty.connectionGeneration };
    const initRace = await Promise.allSettled(['["first-grant"]', '["second-grant"]'].map((accounts, i) => credentials.put({ ...xIn, requestId: `xf-${i}`, expectedGrant: expGrant, fields: { accounts } })));
    assert.equal(initRace.filter((r) => r.status === "fulfilled").length, 1);
    assert.equal(initRace.find((r) => r.status === "rejected").reason.code, "credential_changed");
    const winner = await readX();
    await credentials.put({ ...xIn, requestId: "x-hum", expectedVersion: winner.version, fields: { accounts: '["human-replacement"]' } });
    await assert.rejects(credentials.put({ ...xIn, requestId: "x-stale", expectedVersion: winner.version, fields: { accounts: '["stale"]' } }), (e) => e.code === "credential_changed" && e.status === 409);
    const orig = await readX();
    await cfgX("disc-x", "disconnected");
    await assert.rejects(credentials.put({ ...xIn, requestId: "x-del-ref", actorUserId: "hub:oauth-refresh", asHub: true, expectedVersion: orig.version, expectedGrant: orig, fields: { accounts: '["stale"]' } }), (e) => e.code === "credential_changed");
    await apps.command({ commandId: `${space}:del-x`, spaceId: space, providerId: "x", principal: { kind: "user", id: "owner" } }, "delete");
    await cfgX("rec-x", "configured");

    // X per-account approval fencing vs whole-credential webhook fence.
    const binding = { id: "101", generation: randomUUID(), ownerUserId: "owner", accessToken: "private-initial" };
    const other = { id: "202", generation: randomUUID(), ownerUserId: "owner" };
    const writeX = (accounts, extra = {}) => credentials.put({ ...xIn, requestId: randomUUID(), fields: { accounts: JSON.stringify(accounts) }, ...extra });
    const xPayload = (acc) => ({ messageId: "x-post", senderKind: "user", statement: { target: acc.id, text: '{"text":"Private"}' }, prepared: { accountId: acc.id, accountGeneration: acc.generation, text: "Private" }, preview: { accountId: acc.id, text: "Private" } });
    const stageX = async (name, acc = binding, extra = {}) => {
      const input = { requestId: `${space}:${name}`, connectionId: `${space}:x`, channelId: chApp, providerId: "x", actionId: "post", requestedBy: "owner", payload: xPayload(acc), ...extra };
      await requests.create(input);
      return input;
    };
    const decX = (r) => requests.decide({ requestId: r.requestId, channelId: chApp, spaceId: space, actorUserId: "owner", allow: true });
    const authX = (r) => requests.authorize(r.requestId, r.connectionId, chApp);
    const scopeChanged = (e) => e instanceof AppControlError && e.code === "action_request_scope_changed" && e.status === 409;

    await writeX([binding, other]);
    const listReq = await stageX("acc-list", binding, { actionId: "accounts", payload: { messageId: "list", senderKind: "user", statement: { target: "*", text: "" }, prepared: {}, preview: {} } });
    assert.equal((await decX(listReq)).claimed, true);
    const pendingX = await stageX("surv-pend"), approvedX = await stageX("surv-app");
    assert.equal((await decX(approvedX)).claimed, true);
    const preRot = await credentials.resolve({ requestId: randomUUID(), spaceId: space, providerId: "x" });
    const rotated = { ...binding, accessToken: "private-rotated" };
    await writeX([rotated, other], { asHub: true, expectedVersion: preRot.version, expectedGrant: preRot, actorUserId: "hub:oauth-refresh" });
    await assert.rejects(authX(listReq), scopeChanged);
    await authX(approvedX);
    await writeX([rotated, other, ...["303", "304", "305", "306"].map((id) => ({ id, generation: randomUUID(), ownerUserId: "member" }))]);
    assert.equal((await decX(pendingX)).claimed, true);
    await authX(pendingX);
    await assert.rejects(stageX("bad-owner", binding, { requestedBy: "member" }), scopeChanged);
    await assert.rejects(stageX("bad-prov", binding, { connectionId: `${space}:webhook` }), scopeChanged);

    for (const mut of ["reconnect", "remove", "owner", "connection-recreate"]) {
      const cur = { ...binding, generation: randomUUID() };
      await writeX([cur, other]);
      const q = await stageX(`q-${mut}`, cur), ex = await stageX(`ex-${mut}`, cur);
      await decX(ex);
      if (mut === "connection-recreate") {
        await sql("DELETE FROM data.app_connector_credentials WHERE connection_id=$1", [`${space}:x`]);
        await sql("DELETE FROM data.app_connector_connections WHERE connection_id=$1", [`${space}:x`]);
        await cfgX(`rec-${mut}`);
        await writeX([cur, other]);
      } else {
        await writeX(mut === "remove" ? [other] : [{ ...cur, ...(mut === "reconnect" ? { generation: randomUUID() } : { ownerUserId: "member" }) }, other]);
      }
      await assert.rejects(decX(q), scopeChanged);
      await assert.rejects(authX(ex), scopeChanged);
    }
    const genP = await stageX("gen-p", binding, { connectionId: `${space}:webhook`, providerId: "webhook" });
    const genA = await stageX("gen-a", binding, { connectionId: `${space}:webhook`, providerId: "webhook" });
    await decX(genA);
    await credentials.put({ requestId: "gen-rot", spaceId: space, providerId: "webhook", actorUserId: "owner", fields: { apiToken: "rot" }, policy, at });
    await assert.rejects(decX(genP), scopeChanged);
    await assert.rejects(authX(genA), scopeChanged);

    // Durable X uploads & Norn held requests.
    const upAcc = { id: "101", generation: randomUUID(), ownerUserId: "owner" };
    await writeX([upAcc]);
    const upPayload = { messageId: "up-cmd", senderKind: "agent", senderId: "orig-agent", statement: { target: upAcc.id, text: "src/vid" }, prepared: { accountId: upAcc.id, accountGeneration: upAcc.generation, attachmentName: "private-vid.mp4" }, preview: { accountId: upAcc.id, attachmentName: "private-vid.mp4" } };
    const stageUp = async (name, extra = {}) => {
      const input = { requestId: `${space}:up:${name}`, connectionId: `${space}:x`, channelId: chApp, providerId: "x", actionId: "upload_video", requestedBy: "owner", payload: upPayload, ...extra };
      await requests.create(input);
      return { requestId: input.requestId, spaceId: space, channelId: chApp };
    };
    const setMode = (mode) => policies.set({ requestId: randomUUID(), spaceId: space, providerId: "x", actorUserId: "owner", mode, at });
    const ref = await stageUp("allow-once");
    await assert.rejects(requests.startAllowed({ ...ref, actorUserId: "owner" }), (e) => e instanceof AppControlError && e.status === 403);
    await assert.rejects(requests.startAllowed({ ...ref, actorUserId: "member" }), (e) => e.status === 404);
    await setMode("write");
    const claimed = await Promise.all([requests.startAllowed({ ...ref, actorUserId: "owner" }), requests.startAllowed({ ...ref, actorUserId: "owner" })]);
    assert.equal(claimed.filter((r) => r.claimed).length, 1);
    assert.equal((await requests.executingUpload(ref)).request.status, "executing");
    await requests.authorize(ref.requestId, `${space}:x`, chApp);
    await setMode("ask");
    await assert.rejects(requests.authorize(ref.requestId, `${space}:x`, chApp), (e) => e.status === 403);
    await setMode("write");
    await assert.rejects(requests.settleUpload({ ...ref, status: "completed", receipt: "r".repeat(64 * 1024) }), (e) => e.status === 400);
    const outcomes = [{ status: "completed", receipt: "private-ok" }, { status: "failed", receipt: "private-fail" }];
    const settled = await Promise.all(outcomes.map((o) => requests.settleUpload({ ...ref, ...o })));
    assert.equal(settled.filter((r) => r.stored).length, 1);
    const out = await requests.uploadOutcome(ref);
    assert.equal(out.receipt, outcomes[settled.findIndex((r) => r.stored)].receipt);
    assert.equal(await requests.executingUpload(ref), null);
    await requests.clearUploadOutcome(ref);
    assert.equal(await requests.uploadOutcome(ref), null);

    // Held Norn request: decide approves without executing; claimHeld runs once; admitHeld & withdrawHeld.
    await setMode("ask");
    const held = await stageUp("held-1", { actionId: "publish_video", heldFor: "rprepare1" });
    const claim = (performRef, prepareRef = "rprepare1") => requests.claimHeld({ spaceId: space, channelId: chApp, prepareRef, performRef });
    assert.match((await claim("rperf1")).refusal, /pending, not approved/u);
    const ans = await requests.decide({ ...held, actorUserId: "owner", allow: true });
    assert.deepEqual([ans.claimed, ans.request.status, ans.request.nornPrepareRef], [false, "approved", "rprepare1"]);
    assert.equal((await claim("rperf1")).request.status, "executing");
    assert.equal((await claim("rperf1")).request.requestId, held.requestId);
    assert.match((await claim("rperf2")).refusal, /performed once/u);
    assert.deepEqual(await requests.authorize(held.requestId, `${space}:x`, chApp), { decidedByPerson: true });
    await setMode("write");
    const heldAdm = await stageUp("held-2", { actionId: "publish_video", heldFor: "rprepare2" });
    assert.equal((await requests.admitHeld(heldAdm)).status, "approved");
    assert.equal((await claim("rperf4", "rprepare2")).request.status, "executing");
    assert.deepEqual(await requests.authorize(heldAdm.requestId, `${space}:x`, chApp), { decidedByPerson: false });
    await setMode("ask");
    const heldW = await stageUp("held-3", { actionId: "publish_video", heldFor: "rprepare3" });
    await requests.decide({ ...heldW, actorUserId: "owner", allow: true });
    assert.deepEqual(await requests.withdrawHeld({ spaceId: space, prepareRefs: ["rprepare3"], approved: true }), [chApp]);
    assert.match((await claim("rperf5", "rprepare3")).refusal, /expired, not approved/u);
  });
});

integration("app command & listConnections wire fault recovery (HUB-HP / HUB-HQ)", async () => {
  const { client, ids, close } = await spaceSecretFixture();
  try {
    for (const stage of ["read", "commit", "mismatch"]) {
      const commit = stage !== "read";
      const relationId = randomUUID();
      await client.query(`INSERT INTO data.app_source_relations (relation_id,connection_id,space_id,channel_id,source_kind,source_ref,features_json,version,created_by,created_at,updated_at)
        VALUES ($1,$1,$2,$3,'workflow_run','acme/example:123','{}',1,$4,now(),now())`, [relationId, ids.space, ids.channel, ids.owner]);
      const fault = { matches: commit ? /^COMMIT$/u : /FROM control.scoped_control_command_replays/u, remaining: 1, error: Object.assign(new Error("lost"), { code: "08006" }), checkouts: [] };
      const { database, clients } = recoveringDatabase(() => fault);
      const apps = new PostgresAppRepository(database);
      const input = { commandId: randomUUID(), relationId, principal: { kind: "user", id: ids.owner } };
      if (stage === "mismatch") {
        fault.beforeThrow = () => client.query(`UPDATE control.scoped_control_command_replays SET request_digest=repeat('a',64) WHERE scope_kind='user' AND scope_id=$1 AND command_id=$2`, [ids.owner, input.commandId]);
        await assert.rejects(apps.command(input, "remove-relation"), DatabaseCommitUnknownError);
      } else {
        assert.deepEqual(await apps.command(input, "remove-relation"), { ok: true, reused: commit });
      }
      assert.deepEqual([fault.remaining, clients.length], [0, 2]);
      assert.ok(clients.every((c) => c.ended));
      assert.equal(clients.flatMap((c) => c.queries).filter((s) => s.match(/DELETE FROM data.app_source_relations/u)).length, 1);
      if (commit) assert.equal(clients[1].queries.length, 1);
      if (stage !== "mismatch") assert.deepEqual(await apps.command(input, "remove-relation"), { ok: true, reused: true });
      await assert.rejects(apps.command({ ...input, relationId: randomUUID() }, "remove-relation"), { code: "idempotency_mismatch" });
    }

    const listFault = { matches: /FROM data\.app_connector_connections/u, remaining: 1, error: Object.assign(new Error("lost"), { code: "08006" }), checkouts: [] };
    const { database, clients } = recoveringDatabase(() => listFault);
    const listed = await new PostgresAppRepository(database).listConnections({ requestId: randomUUID(), spaceId: ids.space, actorUserId: ids.owner, channelId: ids.channel, use: true, limit: 50 });
    assert.deepEqual([listed.connections, listFault.remaining, clients.length], [[], 0, 2]);
    const allSql = clients.flatMap((c) => c.queries);
    assert.equal(allSql.some((s) => s.match(/^BEGIN\b|^COMMIT$|\bFOR\s+(?:UPDATE|SHARE)\b/u)), false);
  } finally {
    await client.query("DELETE FROM control.scoped_control_command_replays WHERE scope_kind='user' AND scope_id=$1", [ids.owner]);
    await client.query("DELETE FROM data.app_source_relations WHERE space_id=$1", [ids.space]);
    await close();
  }
});

integration("retained provider results expire at retention and immediately on disconnect across messages, annotations, inbox, executions, and private objects", () =>
  withIsolatedDb("app_result_retention", async ({ client, run, db }) => {
    const content = new PostgresContentRepository(db, "shard-0");
    const messagesRepo = new PostgresMessageRepository(db, "shard-0");
    const spaceId = "retention-space", owner = "retention-owner", channelId = "chan", scope = `channel-user:${channelId}:${owner}`;
    await seedOwnedTestSpace(client, spaceId, owner);
    await run(`INSERT INTO data.channels (channel_id,space_id,name,name_key,mode,search_rank_sequence,version,metadata_json,created_at,updated_at) VALUES ($1,$2,$1,$1,'open',$1,1,'{}',now(),now())`, [channelId, spaceId]);
    await run(`INSERT INTO data.app_connector_connections(space_id,connection_id,version,provider_id,provider_name,status,auth_mode,scopes_json,secret_refs_json,capabilities_json,channel_ids_json,created_by,search_rank_sequence,created_at,updated_at)
      VALUES($1,$1||':gcp',1,'gcp','Google Cloud','configured','oauth','[]','[]','[]','[]',$2,$1,now(),now())`, [spaceId, owner]);

    const addMsg = (id, authorKind, authorId, ageDays, seq) => run(`INSERT INTO data.messages (space_id,channel_id,message_id,timeline_sequence,entity_version,author_kind,author_id,
      message_kind,content_hash,payload_kind,payload_ref,sent_at,updated_at,search_rank_sequence,legacy_body,preview_json,created_at)
      VALUES ($1,$2,$3,$4,1,$5,$6,'xmatrix.message.text','hash','hot-inline',$3,now()-($7::float8*interval '1 day'),now()-($7::float8*interval '1 day'),$3,'cost: 12.34 USD','{"text":"cost"}',now()-($7::float8*interval '1 day'))`,
    [spaceId, channelId, id, seq, authorKind, authorId, ageDays]);
    const addReceipt = async (callerId, appId, ageDays, body) => {
      const receiptId = `system:${callerId}:${appId}`, annotationId = `${COMMAND_RESULT_ANNOTATION_NAMESPACE}:${callerId}:connector:${receiptId}`;
      await messagesRepo.patchSystemAnnotation({ requestId: `ann-${callerId}-${appId}`, spaceId, channelId, messageId: callerId, namespace: COMMAND_RESULT_ANNOTATION_NAMESPACE, annotationId, transform: () => ({ connectorReceipt: { id: receiptId, appId, appName: appId, body, at: new Date().toISOString() } }) });
      await run(`UPDATE data.message_annotations SET created_at=now()-($3::float8*interval '1 day') WHERE space_id=$1 AND annotation_id=$2`, [spaceId, annotationId, ageDays]);
      return annotationId;
    };
    const addExec = (id, providerId, ageDays) => run(`INSERT INTO data.app_connector_executions (execution_id,space_id,channel_id,message_id,provider_id,provider_name,status,reason,result_summary,requested_by,version,created_at,updated_at)
      VALUES ($1,$2,$3,$1,$4,$4,'completed','why','12.34 USD',$5,1,now()-($6::float8*interval '1 day'),now()-($6::float8*interval '1 day'))`, [id, spaceId, channelId, providerId, owner, ageDays]);
    const addPrivate = async (ownerId, ageDays) => {
      const hash = sha(ownerId), key = `restricted/${encodeURIComponent(scope)}/objects/${hash}`;
      await run(`INSERT INTO data.content_objects (space_id,object_id,object_kind,storage_key,checksum,byte_length,direct_child_count,direct_child_bytes,direct_children_digest,created_at,gc_not_before)
        VALUES ($1,$2,'xmatrix.blob.v1',$3,$4,10,0,0,$5,now()-($6::float8*interval '1 day'),now()-($6::float8*interval '1 day')+interval '31 days')`, [spaceId, `scoped:${scope}:sha256:${hash}`, key, hash, sha(""), ageDays]);
      await run(`INSERT INTO data.content_refs (space_id,root_set_id,generation,ref_id,owner_kind,owner_id,child_object_id,child_checksum,child_bytes,logical_bytes,created_at)
        VALUES ($1,$2,0,$3,'connector_result',$4,$5,$6,10,10,now()-($7::float8*interval '1 day'))`, [spaceId, scope, `connector-result:${ownerId}`, ownerId, `scoped:${scope}:sha256:${hash}`, hash, ageDays]);
      return key;
    };

    for (const args of [["system:old:gcp", "app", "gcp", 40, 1], ["connector-event:gcp:old", "app", "gcp", 30, 2], ["system:new:gcp", "app", "gcp", 2, 3], ["user-old", "user", owner, 40, 4], ["system:old:sentry", "app", "sentry", 40, 5], ["user-new", "user", owner, 2, 6]]) await addMsg(...args);
    await run(`INSERT INTO data.channel_documents (space_id,channel_id,storage_mode) VALUES ($1,$2,'document')`, [spaceId, channelId]);
    await run(`INSERT INTO data.channel_document_blocks (space_id,channel_id,block_id,position,entity_version,author_kind,author_id,body,metadata_json,created_at,updated_at)
      SELECT space_id,channel_id,message_id,timeline_sequence::text,entity_version,author_kind,author_id,legacy_body,preview_json,created_at,updated_at FROM data.messages WHERE space_id=$1 AND channel_id=$2`, [spaceId, channelId]);
    await addReceipt("user-old", "gcp", 40, "GCP SECRET COST 99.99 USD");
    await run(`INSERT INTO data.agent_inbox (space_id,channel_id,inbox_id,target_instance_id,wake_kind,source_block_id,body,payload_json,created_at)
      VALUES ($1,$2,'instruction:old','chan:1','connector-receipt-wake','user-old','old result','{"xmatrixConnectorReceiptWake":{"receiptId":"system:user-old:gcp"}}',now())`, [spaceId, channelId]);
    const oldSentryAnn = await addReceipt("user-old", "sentry", 40, "SENTRY ISSUE 42");
    await messagesRepo.patchSystemAnnotation({ requestId: "ann-controls", spaceId, channelId, messageId: "user-old", namespace: COMMAND_RESULT_ANNOTATION_NAMESPACE, annotationId: `${COMMAND_RESULT_ANNOTATION_NAMESPACE}:user-old:controls`, transform: () => ({ controls: [{ target: "self", kind: "effort", selected: "high" }] }) });
    const newGcpAnn = await addReceipt("user-new", "gcp", 2, "GCP FRESH COST 1.23 USD");
    await addExec("exec-old", "gcp", 40); await addExec("exec-new", "gcp", 2); await addExec("exec-sentry", "sentry", 40);
    const oldKey = await addPrivate("system:old:gcp", 29.5), eventKey = await addPrivate("app:gcp:evt-old:chan", 29.5);
    await addPrivate("system:new:gcp", 2); await addPrivate("system:old:sentry", 29.5);

    assert.deepEqual(await content.listSpacesWithDueAppResults({ requestId: "due-1", providers: new Map([["gcp", 29]]) }), [spaceId]);
    const first = await content.expireAppResults({ requestId: "exp-1", spaceId, appId: "gcp", retentionDays: 29 });
    assert.deepEqual({ messages: first.messages, annotations: first.annotations, executions: first.executions, refs: first.refs }, { messages: 2, annotations: 1, executions: 1, refs: 2 });
    assert.deepEqual(await run(`SELECT body,payload_json,acknowledged_at IS NOT NULL AS cleared FROM data.agent_inbox WHERE space_id=$1`, [spaceId]), [{ body: "", payload_json: {}, cleared: true }]);
    assert.deepEqual((await run(`SELECT block_id FROM data.channel_document_blocks WHERE space_id=$1 AND archived_at IS NOT NULL AND body='' AND metadata_json='{}' AND entity_version=2 ORDER BY block_id`, [spaceId])).map((r) => r.block_id), ["connector-event:gcp:old", "system:old:gcp"]);
    assert.deepEqual(await run(`SELECT d.content_revision = c.content_revision AS current FROM data.channel_documents d JOIN data.channel_content_counters c USING (space_id,channel_id) WHERE d.space_id=$1 AND d.channel_id=$2`, [spaceId, channelId]), [{ current: true }]);

    const msgs = Object.fromEntries((await run(`SELECT message_id,deleted_at IS NOT NULL AS deleted,payload_kind,legacy_body,preview_json,annotations_json FROM data.messages WHERE space_id=$1`, [spaceId])).map((r) => [r.message_id, r]));
    for (const id of ["system:old:gcp", "connector-event:gcp:old"]) assert.deepEqual([msgs[id].deleted, msgs[id].payload_kind, msgs[id].legacy_body, msgs[id].preview_json], [true, "redacted", null, null]);
    for (const id of ["system:new:gcp", "user-old", "user-new", "system:old:sentry"]) assert.equal(msgs[id].deleted, false);
    assert.deepEqual(msgs["user-old"].annotations_json.map((a) => a.id).sort(), [oldSentryAnn, `${COMMAND_RESULT_ANNOTATION_NAMESPACE}:user-old:controls`].sort());
    assert.deepEqual(msgs["user-new"].annotations_json.map((a) => a.id), [newGcpAnn]);
    for (const [table, col] of [["message_mutations", "mutation_json"], ["outbox", "payload_json"], ["idempotency_keys", "result_json"]]) {
      assert.equal((await run(`SELECT COUNT(*)::int AS n FROM data.${table} WHERE space_id=$1 AND ${col}::text LIKE '%GCP SECRET COST%'`, [spaceId]))[0].n, 0);
    }
    assert.equal((await run(`SELECT COUNT(*)::int AS n FROM data.message_mutations WHERE space_id=$1 AND mutation_json::text LIKE '%SENTRY ISSUE 42%'`, [spaceId]))[0].n, 1);
    assert.deepEqual((await content.dueDecisionObjects({ requestId: "due-obj", spaceId })).sort(), [oldKey, eventKey].sort());
    assert.ok(await content.claimDecisionObject({ requestId: "claim-1", spaceId, objectKey: oldKey }));
    assert.deepEqual(await content.listSpacesWithDueAppResults({ requestId: "due-2", providers: new Map([["gcp", 29]]) }), []);
    const next = await content.nextAppResultsExpiry({ requestId: "next-1", spaceId, appId: "gcp", retentionDays: 29 });
    assert.ok(next !== null && Math.abs(next - (Date.now() + 27 * DAY)) < 60_000);

    // Disconnecting expires remaining fresh GCP results immediately.
    await run("UPDATE data.app_connector_connections SET status='disconnected' WHERE space_id=$1 AND provider_id='gcp'", [spaceId]);
    assert.deepEqual(await content.listSpacesWithDueAppResults({ requestId: "due-3", providers: new Map([["gcp", 29]]) }), [spaceId]);
    assert.ok((await content.nextAppResultsExpiry({ requestId: "next-2", spaceId, appId: "gcp", retentionDays: 29 })) <= Date.now());
    const gone = await content.expireAppResults({ requestId: "exp-3", spaceId, appId: "gcp", retentionDays: 29 });
    assert.deepEqual({ messages: gone.messages, annotations: gone.annotations, executions: gone.executions, refs: gone.refs }, { messages: 1, annotations: 1, executions: 1, refs: 1 });
    assert.equal(await content.nextAppResultsExpiry({ requestId: "next-3", spaceId, appId: "gcp", retentionDays: 29 }), null);
    assert.equal((await run(`SELECT COUNT(*)::int AS n FROM data.messages WHERE space_id=$1 AND deleted_at IS NULL`, [spaceId]))[0].n, 3);
  }, { shard: true }));
