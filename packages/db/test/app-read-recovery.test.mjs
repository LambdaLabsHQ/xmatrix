import assert from "node:assert/strict";
import test from "node:test";

import { parse } from "libpg-query";

import { CHANNEL_CAPABILITY_POLICIES } from "../dist/channel-capability-policy.js";
import { PostgresAppRepository } from "../dist/index.js";
import { createRecoveryHarness, originLostError } from "./recovery-harness.fixture.mjs";

const NOW = "2026-12-18T07:00:00.000Z";
const LOCKING_CLAUSE = /\bFOR\s+(?:UPDATE|NO\s+KEY\s+UPDATE|SHARE|KEY\s+SHARE)\b/u;

function connectionRow(overrides = {}) {
  return {
    connection_id: "space-1:github",
    space_id: "space-1",
    provider_id: "github",
    provider_name: "GitHub",
    status: "configured",
    auth_mode: "oauth",
    scopes_json: ["repo"],
    secret_refs_json: [],
    capabilities_json: [],
    channel_ids_json: [],
    created_by: "user-1",
    created_at: NOW,
    updated_at: NOW,
    last_checked_at: null,
    error: null,
    metadata_json: { installationId: "42" },
    version: 3,
    ...overrides,
  };
}

function answerAppReads(overrides = {}) {
  const counts = new Map();
  return async ({ text }) => {
    await assert.doesNotReject(() => parse(text), `wrapped SQL must parse: ${text.slice(0, 120)}`);
    for (const [needle, handler] of Object.entries(overrides)) {
      if (text.includes(needle)) {
        const attempt = (counts.get(needle) ?? 0) + 1;
        counts.set(needle, attempt);
        const result = handler(attempt, text);
        if (result !== undefined) return result;
      }
    }
    if (text.startsWith("INSERT INTO data.app_connector_connections")) {
      return { rows: [], rowCount: 0 };
    }
    if (text.includes("AS space_metadata_json")) {
      return {
        rows: [{
          space_id: "space-1",
          channel_id: "chan-1",
          created_by: "user-1",
          features_json: ["issues"],
          space_metadata_json: {},
        }],
        rowCount: 1,
      };
    }
    if (text.includes("FROM data.channels c")) {
      return {
        rows: [{ channel_id: "chan-1", space_id: "space-1", mode: "open", metadata_json: {}, version: 1 }],
        rowCount: 1,
      };
    }
    if (text.includes("FROM data.space_members")) {
      return { rows: [{ role: "owner" }], rowCount: 1 };
    }
    if (text.includes("FROM data.app_connector_connections")) {
      return { rows: [connectionRow()], rowCount: 1 };
    }
    if (text.includes("FROM data.app_source_relations") && text.includes("row_number()")) {
      return {
        rows: [{
          connection_id: "space-1:github",
          source_kind: "repository",
          source_ref: "LambdaLabsHQ/xmatrix",
          features_json: ["pull_request"],
          updated_at: NOW,
        }],
        rowCount: 1,
      };
    }
    if (text.includes("FROM data.app_connector_credentials")) {
      return { rows: [{ connection_id: "space-1:github", field_names_json: ["token"] }], rowCount: 1 };
    }
    if (text.includes("FROM data.app_stripe_account_grants")) {
      return { rows: [], rowCount: 0 };
    }
    if (text.includes("FROM data.app_github_installation_links")) {
      return {
        rows: [{ connection_id: "space-1:github", installation_id: "42", github_user_id: 99 }],
        rowCount: 1,
      };
    }
    if (text.includes("FROM data.app_connector_executions")) {
      return {
        rows: [{
          execution_id: "exec-1",
          space_id: "space-1",
          channel_id: "chan-1",
          message_id: "msg-1",
          provider_id: "github",
          provider_name: "GitHub",
          action_id: "read",
          action_label: "Read",
          status: "completed",
          reason: null,
          connection_id: "space-1:github",
          result_channel_id: "chan-1",
          result_summary: "ok",
          requested_by: "user-1",
          requested_by_label: null,
          requested_by_agent: null,
          requested_by_harness: null,
          remedy: null,
          retry_command: "@github:read:x",
          result_visibility: "public",
          version: 1,
          created_at: NOW,
          updated_at: NOW,
        }],
        rowCount: 1,
      };
    }
    if (text.includes("FROM data.app_source_relations WHERE channel_id=")) {
      return {
        rows: [{
          relation_id: "rel-1",
          connection_id: "space-1:github",
          space_id: "space-1",
          channel_id: "chan-1",
          source_kind: "repository",
          source_ref: "LambdaLabsHQ/xmatrix",
          features_json: ["issues"],
          version: 1,
          created_by: "user-1",
          created_at: NOW,
          updated_at: NOW,
        }],
        rowCount: 1,
      };
    }
    if (text.includes("DISTINCT r.source_kind")) {
      return {
        rows: [{ source_kind: "repository", source_ref: "lambdalabshq/xmatrix", feature: "issues" }],
        rowCount: 1,
      };
    }
    if (text.includes("FROM data.app_connector_oauth_installations i") && text.includes("AS owned")) {
      return {
        rows: [{
          connection_id: "space-1:slack",
          space_id: "space-1",
          credential_version: 2,
          grant_generation: "gen-1",
          status: "configured",
          owned: true,
        }],
        rowCount: 1,
      };
    }
    if (text.includes("FROM data.app_connector_oauth_installations i") && text.includes("i.provider_id='vercel'")) {
      return {
        rows: [{
          connection_id: "space-1:vercel",
          space_id: "space-1",
          installation_id: "inst-1",
          credential_version: 2,
        }],
        rowCount: 1,
      };
    }
    return undefined;
  };
}

function assertLockFreeSingleReads(executed, label) {
  assert.ok(executed.length > 0, `${label} must execute at least one query`);
  assert.equal(
    executed.some((entry) => entry.text.startsWith("BEGIN;") || entry.text === "BEGIN" || entry.text === "COMMIT"),
    false,
    `${label} must skip BEGIN/COMMIT`,
  );
  assert.equal(
    executed.some((entry) => LOCKING_CLAUSE.test(entry.text)),
    false,
    `${label} must not emit row locks`,
  );
  assert.ok(
    executed.every((entry) => entry.text.includes("CROSS JOIN LATERAL (")),
    `${label} must wrap every statement as single_read`,
  );
}

test("app_new_work_preflight keeps contributor roles without taking a Channel lock", () => {
  assert.deepEqual(CHANNEL_CAPABILITY_POLICIES.app_new_work_preflight, {
    principals: ["user", "agent"],
    humanRoles: "contributor",
    lock: "none",
  });
  assert.equal(CHANNEL_CAPABILITY_POLICIES.app_new_work.lock, "share");
});

test("listConnections skips BEGIN/COMMIT, reuses one checkout, and recovers from 08006 (XMATRIX-HUB-HQ)", async () => {
  const healthy = createRecoveryHarness(answerAppReads());
  const healthyApps = new PostgresAppRepository(healthy.database);
  const listed = await healthyApps.listConnections({
    requestId: "req-hq-healthy",
    spaceId: "space-1",
    actorUserId: "user-1",
    channelId: "chan-1",
    use: true,
    limit: 50,
  });
  assert.equal(listed.connections.length, 1);
  assert.equal(listed.connections[0].channelState.bound, true);
  assert.deepEqual(listed.connections[0].githubLinks, [{ installationId: "42", githubUserId: 99 }]);
  assertLockFreeSingleReads(healthy.executed, "listConnections (healthy, use=true)");
  assert.equal(healthy.checkouts.length, 1, "healthy multi-statement read reuses one session checkout");

  let connectionAttempts = 0;
  const recovering = createRecoveryHarness(answerAppReads({
    "FROM data.app_connector_connections": (attempt) => {
      connectionAttempts = attempt;
      if (attempt === 1) throw originLostError();
      return undefined;
    },
  }));
  const recoveringApps = new PostgresAppRepository(recovering.database);
  const recovered = await recoveringApps.listConnections({
    requestId: "req-hq-retry",
    spaceId: "space-1",
    actorUserId: "user-1",
    channelId: "chan-1",
    use: true,
    limit: 50,
  });
  assert.equal(recovered.connections.length, 1);
  assert.equal(connectionAttempts, 2, "failed single_read replays once after 08006");
  assertLockFreeSingleReads(recovering.executed, "listConnections (recovered)");
  assert.equal(recovering.checkouts.length, 2, "retry opens one fresh checkout");
  assert.equal(recovering.checkouts[0].destroyed, true, "stalled checkout is destroyed before retry");

  const failing = createRecoveryHarness(answerAppReads({
    "FROM data.app_stripe_account_grants": () => { throw originLostError(); },
  }));
  const failingApps = new PostgresAppRepository(failing.database);
  await assert.rejects(
    failingApps.listConnections({
      requestId: "req-hq-exhausted",
      spaceId: "space-1",
      actorUserId: "user-1",
      limit: 50,
    }),
    { code: "08006" },
  );
  assert.equal(failing.checkouts.length, 2, "single_read retry stays bounded to one fresh checkout");
  assert.ok(failing.checkouts.every((checkout) => checkout.destroyed), "both failed checkouts are destroyed");
});

test("all remaining PostgresAppRepository read methods run as lock-free single_read and recover from 08006", async () => {
  const cases = [
    {
      label: "getConnection",
      faultOn: "FROM data.app_connector_connections",
      run: (apps) => apps.getConnection({
        requestId: "req-get",
        connectionId: "space-1:github",
        actorUserId: "user-1",
        channelId: "chan-1",
        use: true,
      }),
    },
    {
      label: "listExecutions",
      faultOn: "FROM data.app_connector_executions",
      run: (apps) => apps.listExecutions({
        requestId: "req-execs",
        spaceId: "space-1",
        actorUserId: "user-1",
        limit: 20,
      }),
    },
    {
      label: "executionRetry",
      faultOn: "FROM data.app_connector_executions",
      run: (apps) => apps.executionRetry({
        requestId: "req-exec-retry",
        spaceId: "space-1",
        executionId: "exec-1",
        actorUserId: "user-1",
      }),
    },
    {
      label: "listRelations",
      faultOn: "FROM data.app_source_relations WHERE channel_id=",
      run: (apps) => apps.listRelations({
        requestId: "req-rels",
        channelId: "chan-1",
        principal: { kind: "user", id: "user-1" },
        limit: 20,
      }),
    },
    {
      label: "githubSubscribedSources",
      faultOn: "DISTINCT r.source_kind",
      run: (apps) => apps.githubSubscribedSources({
        requestId: "req-gh-sources",
        installationId: "42",
        limit: 20,
      }),
    },
    {
      label: "oauthEventConnections",
      faultOn: "FROM data.app_connector_oauth_installations i",
      run: (apps) => apps.oauthEventConnections({
        requestId: "req-oauth",
        providerId: "slack",
        appClientId: "client-1",
        installationId: "T123",
        limit: 10,
        eventAt: NOW,
      }),
    },
    {
      label: "vercelEventConnections",
      faultOn: "i.provider_id='vercel'",
      run: (apps) => apps.vercelEventConnections({
        requestId: "req-vercel",
        appClientId: "client-1",
        eventScopeId: "team_abc",
        limit: 10,
      }),
    },
    {
      label: "connectorEventRoutes",
      faultOn: "AS space_metadata_json",
      run: (apps) => apps.connectorEventRoutes({
        requestId: "req-routes",
        connectionId: "space-1:github",
        sourceRef: "LambdaLabsHQ/xmatrix",
        limit: 10,
      }),
    },
  ];

  for (const entry of cases) {
    let attempts = 0;
    const harness = createRecoveryHarness(answerAppReads({
      [entry.faultOn]: (attempt) => {
        attempts = attempt;
        if (attempt === 1) throw originLostError();
        return undefined;
      },
    }));
    const apps = new PostgresAppRepository(harness.database);
    await entry.run(apps);
    assert.equal(attempts, 2, `${entry.label} replays once after 08006`);
    assertLockFreeSingleReads(harness.executed, entry.label);
    assert.equal(harness.checkouts[0].destroyed, true, `${entry.label} destroys stalled checkout`);
  }
});

test("ensureSpaceConnection write still locks the Channel row inside a transaction", async () => {
  const harness = createRecoveryHarness(answerAppReads());
  const apps = new PostgresAppRepository(harness.database);
  await apps.ensureSpaceConnection({
    requestId: "req-ensure",
    spaceId: "space-1",
    channelId: "chan-1",
    actorUserId: "user-1",
  });
  assert.ok(harness.executed.some((entry) => entry.text === "BEGIN" || entry.text.startsWith("BEGIN;")));
  assert.ok(harness.executed.some((entry) => entry.text === "COMMIT"));
  assert.ok(
    harness.executed.some((entry) => entry.text.includes("FROM data.channels c") && /\bFOR\s+SHARE\b/u.test(entry.text)),
    "ensureSpaceConnection write must keep FOR SHARE via app_new_work",
  );
});
