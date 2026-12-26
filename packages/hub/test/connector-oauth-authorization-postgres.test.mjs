import assert from "node:assert/strict";
import { Hono } from "hono";
import {
  HUB_ROUTES as __proto_HUB_ROUTES,
  REPOSITORY_ACCESS_UNAVAILABLE,
  appViewAddress as __proto_appViewAddress,
  deriveHumanConnectionUrl,
  githubRepositoryReference,
  parseAutoLaunchTags,
  repositoryAccessUnavailableDetail,
  sha256Hex,
  stableMachineDaemonId,
  utf8ByteLength,
  withMachineSpawnHarness,
} from "@xmatrix/protocol";
const protocol = {
  HUB_ROUTES: __proto_HUB_ROUTES,
  REPOSITORY_ACCESS_UNAVAILABLE,
  appViewAddress: __proto_appViewAddress,
  deriveHumanConnectionUrl,
  githubRepositoryReference,
  parseAutoLaunchTags,
  repositoryAccessUnavailableDetail,
  sha256Hex,
  stableMachineDaemonId,
  utf8ByteLength,
  withMachineSpawnHarness,
};
import { HUB_ROUTES, appViewAddress } from "@xmatrix/protocol";
import * as db from "../../db/dist/index.js";
import { AppControlError, ControlError, PostgresAppCredentialRepository, PostgresAppRepository } from "../../db/dist/index.js";
import { connectionString, connectorDatabase, integration } from "../../db/test/postgres-database.fixture.mjs";
import { spaceSecretFixture } from "../../db/test/space-secret-postgres.fixture.mjs";
import { getAppConnectorProvider } from "../src/app-connectors.ts";
import { connectionCredentialGrant, credentialRenewal } from "../src/connectors/connection-credentials.ts";
import { parseMailboxes } from "../src/connectors/gmail-mailboxes.ts";
import { gmailPollCallback } from "../src/connectors/gmail-poll-oauth.ts";
import * as oauth from "../src/connectors/oauth.ts";
import { ProviderRequestError } from "../src/connectors/http.ts";
import * as oauthGrantFailure from "../src/connectors/oauth-grant-failure.ts";
import * as githubAuthorization from "../src/github-connect-authorization.ts";
import * as runBinding from "../src/github-repository-token-run-binding.ts";
import { signGitHubAppState } from "../src/index-shared.ts";
import { registrationRepositoryCatalog } from "../src/registration-repository-catalog.ts";
import * as metering from "../src/usage-cost-metering.ts";
import { compileCommonJsSourceModule } from "./support/commonjs-source-module.mjs";
import { withConnectorSpace } from "./support/connector-postgres-space.mjs";
import { stubFetchResponses } from "./support/fetch-responses.mjs";

const loadOAuthRoutes = await compileCommonJsSourceModule(new URL("../src/index-routes-connector-oauth.ts", import.meta.url));
const loadManagement = await compileCommonJsSourceModule(new URL("../src/index-routes-auth-space-management.ts", import.meta.url));
const loadForgetGrant = await compileCommonJsSourceModule(new URL("../src/connectors/forget-grant.ts", import.meta.url));
const loadApps = await compileCommonJsSourceModule(new URL("../src/apps.ts", import.meta.url));
const loadLaunch = await compileCommonJsSourceModule(new URL("../src/launch-target-repositories.ts", import.meta.url));
const loadAuthSpace = await compileCommonJsSourceModule(new URL("../src/index-routes-auth-space.ts", import.meta.url));

const oauthEnv = {
  CONNECTOR_LINEAR_CLIENT_ID: "linear-app", CONNECTOR_LINEAR_CLIENT_SECRET: "linear-secret",
  CONNECTOR_NOTION_CLIENT_ID: "notion-app", CONNECTOR_NOTION_CLIENT_SECRET: "notion-secret",
  CONNECTOR_GMAIL_CLIENT_ID: "ac_gmail", CONNECTOR_COMPOSIO_API_KEY: "composio-key",
  GITHUB_APP_CLIENT_ID: "github-app", GITHUB_APP_CLIENT_SECRET: "github-secret", GITHUB_APP_ID: "1",
  GITHUB_APP_PRIVATE_KEY: "fixture", GITHUB_APP_SLUG: "fixture", HUB_URL: "https://hub.test", APP_URL: "https://xmatrix.test",
};

async function withOAuthSpaces(run) {
  const { client, database, sql } = await connectorDatabase("oauth-space-authorization-test");
  const spaces = [0, 1].map(() => `oauth-authorization-${crypto.randomUUID()}`);
  const repository = new PostgresAppCredentialRepository(database, "test-encryption-key");
  const principal = { id: `oauth-admin-${crypto.randomUUID()}` };
  const confirmations = [];
  const imports = {
    "./connectors/gmail-poll-oauth": { gmailPollCallback },
    "./notion-migration-oauth": { verifyNotionImportOAuthState: async () => undefined, notionImportReturnUrl: () => "https://xmatrix.test/app" },
    "./github-connect-authorization": githubAuthorization,
    "./index-routes-auth-space-management": {
      linkGitHubInstallation: () => assert.fail("refused GitHub Connect cannot link"),
      confirmGitHubInstallations: async (...args) => { confirmations.push(args.slice(1)); },
    },
    "./connectors/oauth": oauth, "./connectors/http": { ProviderRequestError }, "./connectors/oauth-grant-failure": oauthGrantFailure, "./usage-cost-metering": metering,
    "@xmatrix/protocol": { HUB_ROUTES, appViewAddress }, "@xmatrix/db": { ControlError },
    "./connectors/credentials": { connectorCredentialRepository: () => repository, mintConnectorSecret: () => "fixture-secret", INGRESS_KEY_FIELD: "ingressKey" },
    "./app-connectors": { getAppConnectorProvider },
    "./app-connection-check": { checkAppConnection: async () => ({ ok: true }) },
    "./index-shared": {
      requireAuth: async () => principal, requireHumanAuth: u => u, connectorHubOrigin: () => "https://hub.test",
      jsonErrors: async (c, work) => { try { return await work(); } catch (err) { return c.json({ error: err.code }, err.status ?? 500); } },
    },
    "./deployment-origins": { appOrigin: () => "https://xmatrix.test" },
    "./apps": { listAppConnections: async () => [], upsertAppConnection: () => assert.fail("refused Connect cannot write") },
  };
  const app = new Hono();
  loadOAuthRoutes(name => imports[name] ?? {}).registerConnectorOAuthRoutes(app);
  loadManagement(name => imports[name] ?? {}).registerIndexRoutesAuthSpaceManagement(app);
  const start = (spaceId, providerId) => providerId === "github"
    ? app.request(`/api/apps/github/install?spaceId=${encodeURIComponent(spaceId)}&mode=install`, {}, oauthEnv)
    : app.request(`/api/spaces/${spaceId}/app-connections/${providerId}/oauth/start`, { method: "POST" }, oauthEnv);
  const complete = state => app.request(HUB_ROUTES.connector_oauth_complete, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ state, code: "private-code" }) }, oauthEnv);
  try {
    await sql(`INSERT INTO data.space_members(space_id,user_id,role,version,created_at,updated_at)
      VALUES ($1,$3,'admin',1,now(),now()),($2,$3,'member',1,now(),now())`, [...spaces, principal.id]);
    await run({ spaces, sql, repository, principal, start, complete, confirmations });
  } finally {
    await sql("DELETE FROM control.scoped_control_command_replays WHERE scope_kind='space' AND scope_id=ANY($1::text[])", [spaces]);
    await sql("DELETE FROM data.space_deletions WHERE space_id=ANY($1::text[])", [spaces]);
    await sql("DELETE FROM data.space_members WHERE space_id=ANY($1::text[])", [spaces]);
    await database.close?.();
    await client.end();
  }
}

integration("OAuth start and completion enforce live Space admin authority and initiator binding", async () => {
  await withOAuthSpaces(async ({ spaces, sql, repository, principal, start, complete, confirmations }) => {
    const provider = stubFetchResponses([{ body: { redirect_url: "https://connect.composio.dev/link/fixture" } }]);
    try {
      const allowed = await start(spaces[0], "notion");
      assert.equal(allowed.status, 200);
      const state = new URL((await allowed.json()).url).searchParams.get("state");
      assert.equal((await oauth.verifyOAuthState(oauthEnv, state)).spaceId, spaces[0]);
      for (const spaceId of [spaces[1], `absent-${crypto.randomUUID()}`]) {
        for (const providerId of ["notion", "gmail", "github"]) {
          assert.equal((await start(spaceId, providerId)).status, 404);
        }
      }
      assert.equal(provider.calls.length, 0);
      assert.equal((await start(spaces[0], "gmail")).status, 200);
      assert.equal(provider.calls.length, 1);
    } finally { provider.restore(); }

    // GitHub authenticated completion refuses another admin and grants only initiator's Space
    const original = principal.id;
    const other = `other-admin-${crypto.randomUUID()}`;
    await sql("INSERT INTO data.space_members(space_id,user_id,role,version,created_at,updated_at) VALUES ($1,$2,'admin',1,now(),now())", [spaces[0], other]);
    const ghUrl = await githubAuthorization.githubConnectAuthorizeUrl(oauthEnv, { spaceId: spaces[0], userId: original });
    const ghState = new URL(ghUrl).searchParams.get("state");
    const ghProvider = stubFetchResponses([
      { body: { access_token: "temporary-user-token" } },
      { body: { installations: [{ id: 111, account: { login: "fixture", type: "User" } }] } },
      { body: { login: "fixture", id: 31 } },
    ]);
    try {
      principal.id = other;
      assert.match((await (await complete(ghState)).json()).redirect, /github=failed/u);
      assert.equal(ghProvider.calls.length, 0);
      principal.id = original;
      const res = await complete(ghState);
      assert.equal(res.status, 200);
      const redirect = new URL((await res.json()).redirect);
      const grant = redirect.searchParams.get("grant");
      assert.equal(redirect.searchParams.get("github"), "authorized");
      assert.deepEqual(await githubAuthorization.githubGrantInstallationIds(oauthEnv, grant, { spaceId: spaces[0], userId: original }), ["111"]);
      assert.equal(await githubAuthorization.githubGrantInstallationIds(oauthEnv, grant, { spaceId: spaces[1], userId: original }), undefined);
      assert.equal(ghProvider.calls.length, 3);
      assert.deepEqual(confirmations, [[spaces[0], original, 31, ["111"]]]);
    } finally { principal.id = original; ghProvider.restore(); }

    // Completion rechecks live authority across demotion / removal / scheduled deletion
    const states = await Promise.all(["notion", "gmail"].map(async pid => [pid,
      await signGitHubAppState({ providerId: pid, spaceId: spaces[0], userId: principal.id, nonce: crypto.randomUUID(), expiresAt: Date.now() + 60_000 }, oauth.oauthClient(oauthEnv, pid).clientSecret)]));
    states.push(["github", new URL(await githubAuthorization.githubConnectAuthorizeUrl(oauthEnv, { spaceId: spaces[0], userId: principal.id })).searchParams.get("state")]);
    const noCalls = stubFetchResponses([]);
    try {
      for (const role of ["member", "viewer", null, "deleting"]) {
        await sql("DELETE FROM data.space_members WHERE space_id=$1 AND user_id=$2", [spaces[0], principal.id]);
        if (role) await sql("INSERT INTO data.space_members(space_id,user_id,role,version,created_at,updated_at) VALUES ($1,$2,$3,1,now(),now())", [spaces[0], principal.id, role === "deleting" ? "admin" : role]);
        if (role === "deleting") await sql(`INSERT INTO data.space_deletions
          (space_id,space_name,owner_user_id,requested_at,purge_after,state,members_json,automations_json,version,updated_at)
          VALUES ($1,'test',$2,now(),now()+interval '1 day','scheduled','[]','[]',1,now())`, [spaces[0], principal.id]);
        for (const [pid, st] of states) {
          const res = await complete(st);
          assert.equal(res.status, 200);
          assert.match((await res.json()).redirect, pid === "github" ? /github=failed/u : /oauth=failed/u);
          assert.equal(noCalls.calls.length, 0);
        }
      }
    } finally { noCalls.restore(); }

    // Completion replay stored in PostgreSQL short-circuits duplicate state completion while still enforcing live admin authority
    await sql("DELETE FROM data.space_deletions WHERE space_id=$1", [spaces[0]]);
    await sql("DELETE FROM data.space_members WHERE space_id=$1 AND user_id=$2", [spaces[0], principal.id]);
    await sql("INSERT INTO data.space_members(space_id,user_id,role,version,created_at,updated_at) VALUES ($1,$2,'admin',1,now(),now())", [spaces[0], principal.id]);
    const linStart = await start(spaces[0], "linear");
    assert.equal(linStart.status, 200);
    const linState = new URL((await linStart.json()).url).searchParams.get("state");
    const linVerified = await oauth.verifyOAuthState(oauthEnv, linState);
    assert.ok(linVerified?.nonce);
    const recordedRedirect = `https://xmatrix.test${appViewAddress(spaces[0], "apps", "linear", { oauth: "connected" })}`;
    assert.equal(await repository.readOAuthCompletionReplay({
      requestId: crypto.randomUUID(), spaceId: spaces[0], providerId: "linear", actorUserId: principal.id, nonce: linVerified.nonce,
    }), null);
    await repository.recordOAuthCompletionReplay({
      requestId: crypto.randomUUID(), spaceId: spaces[0], providerId: "linear", actorUserId: principal.id,
      nonce: linVerified.nonce, redirect: recordedRedirect, at: new Date().toISOString(),
    });
    const noReplayCalls = stubFetchResponses([]);
    try {
      const replayed = await complete(linState);
      assert.equal(replayed.status, 200);
      assert.equal((await replayed.json()).redirect, recordedRedirect);
      assert.equal(noReplayCalls.calls.length, 0);
      // Demoting the initiator still blocks replay at the DB authority boundary
      await sql("UPDATE data.space_members SET role='member' WHERE space_id=$1 AND user_id=$2", [spaces[0], principal.id]);
      const demoted = await complete(linState);
      assert.equal(demoted.status, 200);
      assert.match((await demoted.json()).redirect, /oauth=failed/u);
      assert.equal(noReplayCalls.calls.length, 0);
    } finally { noReplayCalls.restore(); }
  });
});

integration("credential renewals apply sequentially against read version and never overwrite admin saves", async () => {
  const PROVIDER = "appstoreconnect";
  const policy = { allowed: ["issuerId", "keyId", "privateKey", "webhookSecret", "vendorNumber", "webSession"] };
  await withConnectorSpace({ name: "credential-renewal", providerId: PROVIDER, providerName: "App Store Connect", authMode: "api-token" },
    async ({ space, database }) => {
      const material = "credential-renewal-encryption-test-material";
      const store = new PostgresAppCredentialRepository(database, material);
      const env = { RELAY_POSTGRES: { connectionString }, RELAY_POSTGRES_SHARD_ID: "shard-0", XMATRIX_SECRET_CATALOG_KEY: material };
      const read = () => store.resolve({ requestId: crypto.randomUUID(), spaceId: space, providerId: PROVIDER });
      const adminSave = fields => store.put({ requestId: crypto.randomUUID(), spaceId: space, providerId: PROVIDER, actorUserId: "owner", fields, policy, at: new Date().toISOString() });
      await adminSave({ keyId: "2X9R4HXF34", privateKey: "key", webSession: "myacinfo=first" });

      const grant = await connectionCredentialGrant(env, space, PROVIDER);
      assert.equal(grant.values.webSession, "myacinfo=first");
      const save = credentialRenewal(env, space, PROVIDER, grant.version);
      await save({ vendorNumber: "87654321" });
      await save({ webSession: "myacinfo=rotated" });
      const saved = await read();
      assert.deepEqual([saved.values.vendorNumber, saved.values.webSession, saved.values.keyId, saved.version],
        ["87654321", "myacinfo=rotated", "2X9R4HXF34", grant.version + 2]);

      const grant2 = await connectionCredentialGrant(env, space, PROVIDER);
      await adminSave({ webSession: "myacinfo=admin" });
      await assert.rejects(credentialRenewal(env, space, PROVIDER, grant2.version)({ webSession: "myacinfo=stale" }), e => e.code === "credential_changed");
      assert.equal((await read()).values.webSession, "myacinfo=admin");

      await assert.rejects(store.put({ requestId: crypto.randomUUID(), spaceId: space, providerId: PROVIDER, actorUserId: "hub:provider-renewal", fields: { vendorNumber: "1" }, policy, at: new Date().toISOString(), asHub: true }),
        e => e.code === "credential_changed");
    });
});

integration("disconnect enforces live admin authority and guards against provider failure, reconnects, and recreated versions", async () => {
  const at = "2026-10-09T00:00:00.000Z";
  const policy = { allowed: ["mailboxes"] };
  const mailboxes = account => JSON.stringify([{ account, address: "me@example.com", owner: "user:owner" }]);
  const accountOf = values => (values.mailboxes ? parseMailboxes(values.mailboxes)[0].account : values.mailboxes);
  const { client, database, sql } = await connectorDatabase("connector-disconnect-test");
  const spaceId = `disconnect-${crypto.randomUUID()}`;
  const repository = new PostgresAppCredentialRepository(database, "test-secret-catalog-key");
  const input = { spaceId, providerId: "gmail", actorUserId: "owner" };
  const write = accountId => repository.put({ requestId: crypto.randomUUID(), ...input, fields: { mailboxes: accountId === null ? null : mailboxes(accountId) }, policy, at });
  const read = () => repository.resolve({ requestId: crypto.randomUUID(), spaceId, providerId: "gmail" });
  const effects = [];
  let deleting = async () => {};
  const deps = {
    "../app-connectors": { getAppConnectorProvider }, "./credentials": { connectorCredentialRepository: () => repository },
    "./oauth": { grantFieldsForgottenOnDisconnect: oauth.grantFieldsForgottenOnDisconnect, oauthClient: oauth.oauthClient },
    "./composio": { deleteComposioAccount: async (k, id) => { effects.push([k, id]); await deleting(); } },
    "./gmail-mailboxes": { parseMailboxes }, "../usage-cost-metering": metering,
  };
  const { forgetConnectionGrant } = loadForgetGrant(name => { assert.ok(deps[name], name); return deps[name]; });
  const discEnv = { CONNECTOR_GMAIL_CLIENT_ID: "ac_gmail", CONNECTOR_COMPOSIO_API_KEY: "project-key" };
  const disconnect = actorUserId => forgetConnectionGrant(discEnv, { ...input, actorUserId });
  try {
    await sql(`INSERT INTO data.space_members(space_id,user_id,role,version,created_at,updated_at)
      VALUES ($1,'owner','owner',1,$2,$2),($1,'member','member',1,$2,$2),($1,'viewer','viewer',1,$2,$2)`, [spaceId, at]);
    await sql(`INSERT INTO data.app_connector_connections
      (space_id,connection_id,version,provider_id,provider_name,status,auth_mode,scopes_json,secret_refs_json,capabilities_json,channel_ids_json,created_by,search_rank_sequence,created_at,updated_at)
      VALUES ($1,$1||':gmail',1,'gmail','Gmail','configured','oauth','[]','[]','[]','[]','owner',$1||':rank',$2,$2)`, [spaceId, at]);
    await write("ca_original");

    const apps = new PostgresAppRepository(database);
    assert.ok((await apps.getConnection({ requestId: "member-read", connectionId: `${spaceId}:gmail`, actorUserId: "member" })).connection);
    for (const actor of ["member", "viewer", "outsider"]) {
      await assert.rejects(disconnect(actor), e => e instanceof AppControlError && e.status === 404);
    }
    await sql("UPDATE data.space_members SET role='member' WHERE space_id=$1 AND user_id='owner'", [spaceId]);
    await assert.rejects(disconnect("owner"), e => e instanceof AppControlError && e.status === 404);
    assert.deepEqual(effects, []);
    await sql("UPDATE data.space_members SET role='admin' WHERE space_id=$1 AND user_id='owner'", [spaceId]);
    await sql(`INSERT INTO data.space_deletions(space_id,space_name,owner_user_id,requested_at,purge_after,state,members_json,automations_json,version,updated_at)
      VALUES($1,'test','owner',$2,$2::timestamptz+interval '1 day','scheduled','[]','[]',1,$2)`, [spaceId, at]);
    await assert.rejects(disconnect("owner"), e => e instanceof AppControlError && e.status === 404);
    assert.deepEqual(effects, []);
    await sql("DELETE FROM data.space_deletions WHERE space_id=$1", [spaceId]);

    // Provider failure, reconnect race, recreated version race, then clean disconnect
    deleting = async () => { throw new Error("provider unavailable"); };
    await assert.rejects(disconnect("owner"), /provider unavailable/u);
    assert.equal(accountOf((await read()).values), "ca_original");

    deleting = async () => { await write("ca_reconnected"); };
    await assert.rejects(disconnect("owner"), e => e instanceof AppControlError && e.status === 409);
    assert.equal(accountOf((await read()).values), "ca_reconnected");

    const beforeRecreate = await read();
    deleting = async () => { await write(null); await write("ca_recreated"); };
    await assert.rejects(disconnect("owner"), e => e instanceof AppControlError && e.status === 409);
    const recreated = await read();
    assert.equal(accountOf(recreated.values), "ca_recreated");
    assert.ok(recreated.version <= beforeRecreate.version);

    deleting = async () => {};
    await disconnect("owner");
    assert.equal(await read(), null);
  } finally {
    for (const table of ["space_deletions", "app_connector_credentials", "app_connector_connections", "space_members"]) {
      await sql(`DELETE FROM data.${table} WHERE space_id=$1`, [spaceId]);
    }
    await database.close?.();
    await client.end();
  }
});

integration("member authorization HTTP and inference routes refuse readers before touching upstream GitHub", async () => {
  const privateRepo = { value: "org/private-synthetic", private: true, description: "SYNTHETIC-PRIVATE-REPO-METADATA" };
  const source = await spaceSecretFixture();
  const { client, ids } = source;
  const database = db.createAuthorityDatabase({
    connectionString: process.env.XMATRIX_TEST_POSTGRES_URL, shardId: "shard-0",
    applicationName: "connector-member-authorization-test", statementTimeoutMs: 5_000, transactionTimeoutMs: 10_000,
  });
  try {
    await client.query(`INSERT INTO data.app_connector_connections
      (space_id,connection_id,version,provider_id,provider_name,status,auth_mode,scopes_json,secret_refs_json,capabilities_json,channel_ids_json,created_by,search_rank_sequence,created_at,updated_at,metadata_json)
      VALUES ($1,$1||':github',1,'github','GitHub','configured','api-token','[]','[]','[]','[]',$2,$1||':github',now(),now(),'{}')`, [ids.space, ids.admin]);
    await client.query("UPDATE data.channels SET metadata_json=jsonb_build_object('intakeOf',$2::text) WHERE channel_id=$1", [ids.channel, ids.owner]);
    const appAPI = loadApps(name => ({ "@xmatrix/db": db, "@xmatrix/protocol": protocol, "./postgres-authority-http": { postgresAuthorityDatabase: () => database } })[name] ?? {});
    const calls = { mint: 0, launch: 0, completion: 0, inference: 0, checkouts: [] };
    const imports = {
      "@xmatrix/protocol": protocol, "@xmatrix/db": db, "./github-repository-token-run-binding": runBinding,
      "./app-connectors": {
        resolveAppConnectorCompletionOptions: async () => { calls.completion++; return [{ id: "synthetic-private", value: "private-synthetic", label: "SYNTHETIC-PRIVATE-REPO-METADATA" }]; },
        mintGitHubRepositoryToken: async () => { calls.mint++; return { token: "synthetic-scoped-token" }; },
      },
      "./index-shared": {
        requireMachineDaemonAuth: async () => ({ ownerUserId: ids.owner, machineId: ids.machine }),
        requireAuth: async () => ({ id: ids.owner }),
        jsonErrors: async (c, work) => { try { return await work(); } catch (err) { return c.json({ error: err.code ?? "failed" }, err.status ?? 500); } },
      },
      "./spaces": { getChannel: async () => ({ channel: { spaceId: ids.space } }), getSpace: async () => ({ space: { id: ids.space } }) },
      "./space-reads": { getChannel: async () => ({ channel: { spaceId: ids.space } }), getSpace: async () => ({ space: { id: ids.space } }) },
      "./postgres-workspace-authority": { workspaceRepository: () => ({}), listOwnerWorkspaces: async () => [] },
      "./launch-target-repositories": loadLaunch(name => ({ "./app-connectors": { spaceLaunchTargetRepositories: async () => { calls.launch++; return [privateRepo]; } }, "./apps": appAPI })[name] ?? {}),
      "./apps": appAPI,
      "./runtime": {
        recordRunCheckout: async (_e, checkout) => { calls.checkouts.push(checkout); },
        runtimeRepository: () => ({ getRun: async () => ({ run: { status: "running", channelId: ids.channel, metadata: { executionKey: source.run.executionKey, machineId: ids.machine, remoteRepo: "org/repo" } } }) }),
      },
      "./index-routes-auth-space-instances": { registerIndexRoutesAuthSpaceInstances() {} },
      "./index-routes-auth-space-management": { registerIndexRoutesAuthSpaceManagement(a) { loadManagement(n => imports[n] ?? {}).registerIndexRoutesAuthSpaceManagement(a); } },
      "./index-routes-machine-executions": { registerMachineExecutionRoutes() {} },
      "./index-routes-reply-recovery": { registerReplyRecoveryRoutes() {} },
    };
    const app = new Hono();
    loadAuthSpace(name => imports[name] ?? {}).registerIndexRoutesAuthSpace(app);
    const setRole = role => client.query("UPDATE data.space_members SET role=$3 WHERE space_id=$1 AND user_id=$2", [ids.space, ids.owner, role]);
    const reqToken = bound => app.request(protocol.HUB_ROUTES.machine_daemon_github_repository_token, {
      method: "POST", headers: { "content-type": "application/json" },
      body: JSON.stringify({ channelId: ids.channel, repository: "org/repo", ...(bound ? { runId: ids.run, executionKey: source.run.executionKey } : {}) }),
    }, { GITHUB_REPOSITORY_TOKEN_LEGACY_UNBOUND_ENABLED: "true" });

    // Token route (legacy + bound)
    for (const bound of [false, true]) {
      await setRole("member");
      assert.equal((await reqToken(bound)).status, 200);
      const before = calls.mint;
      for (const role of ["participant", "viewer"]) {
        await setRole(role);
        const res = await reqToken(bound);
        assert.deepEqual([res.status, (await res.json()).error, calls.mint], [403, "github_repository_token_requires_member", before]);
      }
    }
    assert.deepEqual(calls.checkouts.map(c => c.repository), ["org/repo"]);

    // Launch-target, completion, and inference routes
    await setRole("member");
    assert.match(await (await app.request(`/api/spaces/${ids.space}/launch-targets`, {}, {})).text(), /SYNTHETIC-PRIVATE-REPO-METADATA/u);
    assert.match(await (await app.request(`/api/spaces/${ids.space}/app-connections/github/completion?source=github-repositories&parent=org`, {}, {})).text(), /SYNTHETIC-PRIVATE-REPO-METADATA/u);
    const infer = () => registrationRepositoryCatalog({}, database, ids.space, async () => { calls.inference++; return [privateRepo]; })(ids.owner);
    assert.deepEqual((await infer()).repositories, ["org/private-synthetic"]);

    const before = { ...calls };
    for (const role of ["participant", "viewer"]) {
      await setRole(role);
      const launchRes = await app.request(`/api/spaces/${ids.space}/launch-targets`, {}, {});
      const launchBody = await launchRes.json();
      assert.deepEqual([launchRes.status, launchBody.repos, launchBody.repoStatus, launchBody.repoStatusDetail, calls.launch],
        [200, [], "unavailable", "github_repositories_require_member", before.launch]);
      const compRes = await app.request(`/api/spaces/${ids.space}/app-connections/github/completion?source=github-repositories&parent=org`, {}, {});
      assert.equal(compRes.status, 403);
      assert.doesNotMatch(await compRes.text(), /private-synthetic|SYNTHETIC-PRIVATE-REPO-METADATA/u);
      assert.equal(calls.completion, before.completion);
      assert.equal(await infer(), undefined);
      assert.equal(calls.inference, before.inference);
    }
  } finally {
    try { await client.query("DELETE FROM data.app_connector_connections WHERE space_id=$1", [ids.space]); }
    finally { await database.close?.(); await source.close(); }
  }
});
