import assert from "node:assert/strict";
import test from "node:test";
import { parse } from "libpg-query";

import { CHANNEL_CAPABILITY_POLICIES } from "../dist/channel-capability-policy.js";
import { PostgresAppRepository } from "../dist/index.js";
import {
  assertNoExplicitTransaction,
  createRecoveryHarness,
  originLostError,
} from "./recovery-harness.fixture.mjs";
import { sourceText } from "./source-file.fixture.mjs";

const NOW = "2026-12-18T07:00:00.000Z";
const LOCKING_CLAUSE = /\bFOR\s+(?:UPDATE|NO\s+KEY\s+UPDATE|SHARE|KEY\s+SHARE)\b/u;

function answerAppReads(overrides = {}) {
  const counts = new Map();
  const routes = [
    ["INSERT INTO data.app_connector_connections", []],
    ["AS space_metadata_json", [{ space_id: "space-1", channel_id: "chan-1", created_by: "user-1", features_json: ["issues"], space_metadata_json: {} }]],
    ["FROM data.channels c", [{ channel_id: "chan-1", space_id: "space-1", mode: "open", metadata_json: {}, version: 1 }]],
    ["FROM data.app_connector_executions", [{
      execution_id: "exec-1", space_id: "space-1", channel_id: "chan-1", message_id: "msg-1",
      provider_id: "github", provider_name: "GitHub", action_id: "read", action_label: "Read",
      status: "completed", reason: null, connection_id: "space-1:github", result_channel_id: "chan-1",
      result_summary: "ok", requested_by: "user-1", requested_by_label: null, requested_by_agent: null,
      requested_by_harness: null, remedy: null, retry_command: "@github:read:x",
      result_visibility: "public", version: 1, created_at: NOW, updated_at: NOW,
    }]],
    ["FROM data.space_members", [{ role: "owner" }]],
    ["FROM data.app_connector_connections", [{
      connection_id: "space-1:github", space_id: "space-1", provider_id: "github", provider_name: "GitHub",
      status: "configured", auth_mode: "oauth", scopes_json: ["repo"], secret_refs_json: [],
      capabilities_json: [], channel_ids_json: [], created_by: "user-1", created_at: NOW, updated_at: NOW,
      last_checked_at: null, error: null, metadata_json: { installationId: "42" }, version: 3,
    }]],
    ["FROM data.app_source_relations WHERE channel_id=", [{
      relation_id: "rel-1", connection_id: "space-1:github", space_id: "space-1", channel_id: "chan-1",
      source_kind: "repository", source_ref: "LambdaLabsHQ/xmatrix", features_json: ["issues"],
      version: 1, created_by: "user-1", created_at: NOW, updated_at: NOW,
    }]],
    ["row_number()", [{ connection_id: "space-1:github", source_kind: "repository", source_ref: "LambdaLabsHQ/xmatrix", features_json: ["pull_request"], updated_at: NOW }]],
    ["FROM data.app_connector_credentials", [{ connection_id: "space-1:github", field_names_json: ["token"] }]],
    ["FROM data.app_stripe_account_grants", []],
    ["FROM data.app_github_installation_links", [{ connection_id: "space-1:github", installation_id: "42", github_user_id: 99 }]],
    ["DISTINCT r.source_kind", [{ source_kind: "repository", source_ref: "lambdalabshq/xmatrix", feature: "issues" }]],
    ["AS owned", [{ connection_id: "space-1:slack", space_id: "space-1", credential_version: 2, grant_generation: "gen-1", status: "configured", owned: true }]],
    ["i.provider_id='vercel'", [{ connection_id: "space-1:vercel", space_id: "space-1", installation_id: "inst-1", credential_version: 2 }]],
  ];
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
    for (const [needle, rows] of routes) {
      if (text.includes(needle)) return { rows, rowCount: rows.length };
    }
    return undefined;
  };
}

function assertLockFreeSingleReads(executed, label) {
  assert.ok(executed.length > 0, label);
  assertNoExplicitTransaction(executed, label);
  assert.equal(executed.some((e) => LOCKING_CLAUSE.test(e.text)), false, `${label}: no row locks`);
  assert.ok(executed.every((e) => e.text.includes("CROSS JOIN LATERAL (")), `${label}: single_read`);
}

test("app_new_work_preflight keeps contributor roles lock-free, ensureSpaceConnection keeps FOR SHARE, and route reads share LIVE_SOURCE_RELATION_SQL", async () => {
  assert.deepEqual(CHANNEL_CAPABILITY_POLICIES.app_new_work_preflight, {
    principals: ["user", "agent"], humanRoles: "contributor", lock: "none",
  });
  assert.equal(CHANNEL_CAPABILITY_POLICIES.app_new_work.lock, "share");

  const harness = createRecoveryHarness(answerAppReads());
  await new PostgresAppRepository(harness.database).ensureSpaceConnection({
    requestId: "req-ensure", spaceId: "space-1", channelId: "chan-1", actorUserId: "user-1",
  });
  assert.ok(harness.executed.some((e) => e.text === "BEGIN" || e.text.startsWith("BEGIN;")));
  assert.ok(harness.executed.some((e) => e.text === "COMMIT"));
  assert.ok(harness.executed.some((e) => e.text.includes("FROM data.channels c") && /\bFOR\s+SHARE\b/u.test(e.text)));

  const text = sourceText("app-control.ts");
  const routes = text.split("tx.query").slice(1)
    .filter((q) => /FROM data\.app_source_relations r JOIN data\.app_connector_connections c/u.test(q))
    .filter((q) => !/app_github_subscribed_sources_v/u.test(q.slice(0, 200)));
  assert.ok(routes.length >= 2);
  for (const q of routes) {
    assert.match(q.slice(0, 2_000), /\$\{LIVE_SOURCE_RELATION_SQL\}/u);
  }
  assert.equal(text.match(/c\.status='configured'\n\s+AND NOT EXISTS \(SELECT 1 FROM data\.space_deletions/gu)?.length, 1);
});

test("PostgresAppRepository read methods run lock-free single_read, reuse checkouts, and recover once from 08006 (XMATRIX-HUB-HQ)", async () => {
  const healthy = createRecoveryHarness(answerAppReads());
  const listed = await new PostgresAppRepository(healthy.database).listConnections({
    requestId: "req-hq-healthy", spaceId: "space-1", actorUserId: "user-1", channelId: "chan-1", use: true, limit: 50,
  });
  assert.equal(listed.connections.length, 1);
  assert.equal(listed.connections[0].channelState.bound, true);
  assert.deepEqual(listed.connections[0].githubLinks, [{ installationId: "42", githubUserId: 99 }]);
  assertLockFreeSingleReads(healthy.executed, "listConnections (healthy)");
  assert.equal(healthy.checkouts.length, 1);

  const failing = createRecoveryHarness(answerAppReads({
    "FROM data.app_stripe_account_grants": () => { throw originLostError(); },
  }));
  await assert.rejects(
    new PostgresAppRepository(failing.database).listConnections({
      requestId: "req-hq-exhausted", spaceId: "space-1", actorUserId: "user-1", limit: 50,
    }),
    { code: "08006" },
  );
  assert.equal(failing.checkouts.length, 2);
  assert.ok(failing.checkouts.every((c) => c.destroyed));

  const cases = [
    ["listConnections", "FROM data.app_connector_connections", (a) => a.listConnections({ requestId: "req-hq-retry", spaceId: "space-1", actorUserId: "user-1", channelId: "chan-1", use: true, limit: 50 })],
    ["getConnection", "FROM data.app_connector_connections", (a) => a.getConnection({ requestId: "req-get", connectionId: "space-1:github", actorUserId: "user-1", channelId: "chan-1", use: true })],
    ["listExecutions", "FROM data.app_connector_executions", (a) => a.listExecutions({ requestId: "req-execs", spaceId: "space-1", actorUserId: "user-1", limit: 20 })],
    ["executionRetry", "FROM data.app_connector_executions", (a) => a.executionRetry({ requestId: "req-exec-retry", spaceId: "space-1", executionId: "exec-1", actorUserId: "user-1" })],
    ["listRelations", "FROM data.app_source_relations WHERE channel_id=", (a) => a.listRelations({ requestId: "req-rels", channelId: "chan-1", principal: { kind: "user", id: "user-1" }, limit: 20 })],
    ["githubSubscribedSources", "DISTINCT r.source_kind", (a) => a.githubSubscribedSources({ requestId: "req-gh-sources", installationId: "42", limit: 20 })],
    ["oauthEventConnections", "FROM data.app_connector_oauth_installations i", (a) => a.oauthEventConnections({ requestId: "req-oauth", providerId: "slack", appClientId: "client-1", installationId: "T123", limit: 10, eventAt: NOW })],
    ["vercelEventConnections", "i.provider_id='vercel'", (a) => a.vercelEventConnections({ requestId: "req-vercel", appClientId: "client-1", eventScopeId: "team_abc", limit: 10 })],
    ["connectorEventRoutes", "AS space_metadata_json", (a) => a.connectorEventRoutes({ requestId: "req-routes", connectionId: "space-1:github", sourceRef: "LambdaLabsHQ/xmatrix", limit: 10 })],
  ];
  for (const [label, faultOn, run] of cases) {
    let attempts = 0;
    const harness = createRecoveryHarness(answerAppReads({
      [faultOn]: (attempt) => { attempts = attempt; if (attempt === 1) throw originLostError(); return undefined; },
    }));
    await run(new PostgresAppRepository(harness.database));
    assert.equal(attempts, 2, `${label} replays once`);
    assertLockFreeSingleReads(harness.executed, label);
    assert.equal(harness.checkouts[0].destroyed, true, `${label} destroys stalled checkout`);
  }
});
