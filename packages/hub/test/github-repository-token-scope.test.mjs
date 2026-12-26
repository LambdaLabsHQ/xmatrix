import assert from "node:assert/strict";
import { test } from "node:test";
import { Hono } from "hono";
import {
  CONNECTOR_RECEIPT_FIXES_KEY,
  PRIVATE_CONNECTOR_RESULT,
  appResultRetentionNotice,
  connectorReceiptBody,
  connectorReceiptFixesOf,
  connectorReceiptMessageId,
  parseConnectorReceipt,
  plainRecord,
  utf8ByteLength,
} from "@xmatrix/protocol";
const protocol = {
  CONNECTOR_RECEIPT_FIXES_KEY,
  PRIVATE_CONNECTOR_RESULT,
  appResultRetentionNotice,
  connectorReceiptBody,
  connectorReceiptFixesOf,
  connectorReceiptMessageId,
  parseConnectorReceipt,
  plainRecord,
  utf8ByteLength,
};
import { ControlError } from "../../db/src/control-error.ts";

import * as appConnectors from "../src/app-connectors.ts";
import { isGitHubConnectorCommand } from "../src/connectors/github-command.ts";
import { grantFieldsForgottenOnDisconnect } from "../src/connectors/oauth.ts";
import * as authorization from "../src/github-connect-authorization.ts";
import {
  githubRepositoryTokenRunRefusal,
  legacyUnboundRepositoryTokenEnabled,
} from "../src/github-repository-token-run-binding.ts";
import * as subscriptionDomain from "../src/github-subscription-domain.ts";
import { signGitHubAppState } from "../src/index-shared.ts";
import { compileCommonJsSourceModule, loadCommonJsSourceModule } from "./support/commonjs-source-module.mjs";
import {
  GITHUB_LINKER,
  githubActionContext,
  githubAppEnv,
  githubConnection,
  githubLinkerAnswer,
  githubProviderManifest,
  jsonResponse,
  stubGitHubFetch,
  stubGitHubInstallation,
} from "./support/github-app.mjs";

const {
  executeAppConnectorProviderAction,
  githubConnectionInstallationIds,
  listGitHubUserInstallations,
  mintGitHubRepositoryToken,
  resolveAppConnectorCompletionOptions,
  spaceLaunchTargetRepositories,
} = appConnectors;

const GITHUB_APP_ENV = await githubAppEnv();
const AUTH_ENV = {
  GITHUB_APP_CLIENT_ID: "client-id",
  GITHUB_APP_CLIENT_SECRET: "client-secret",
  HUB_URL: "https://hub.test",
  APP_URL: "https://app.test",
  ...GITHUB_APP_ENV,
};
const loadManagementRoutes = await compileCommonJsSourceModule(new URL("../src/index-routes-auth-space-management.ts", import.meta.url));

const scopedConnection = (installationIds = ["777"], githubUserId = GITHUB_LINKER.githubUserId) =>
  githubConnection({
    metadata: { installationIds },
    githubLinks: installationIds.map((installationId) => ({ installationId, githubUserId })),
  });

test("mintGitHubRepositoryToken narrows to one repo, downgrades read-only, handles lookup outages, and enforces live delegation", async () => {
  const mint = (conn = scopedConnection(), owner = "LambdaLabsHQ", repo = "xmatrix") =>
    mintGitHubRepositoryToken(GITHUB_APP_ENV, conn, owner, repo);

  // 1. Write token narrowed to one repository and minimal permissions.
  let stub = stubGitHubInstallation({ contents: "write", metadata: "read" }, () => jsonResponse({}),
    { token: "ghs_scoped", expires_at: "2026-08-06T01:00:00Z" });
  try {
    const grant = await mint();
    const mintCall = stub.calls.find((c) => c.url.includes("/access_tokens"));
    assert.deepEqual(mintCall.body, { repositories: ["xmatrix"], permissions: { contents: "write", metadata: "read" } });
    assert.equal(grant.token, "ghs_scoped");
    assert.equal(grant.expiresAt, "2026-08-06T01:00:00Z");
    assert.deepEqual(grant.repository, { owner: "LambdaLabsHQ", repo: "xmatrix" });
    assert.ok(grant.capabilities.includes("github.contents.write"));
  } finally { stub.restore(); }

  // 2. Read-only installation and 422 downgrade from write to read.
  stub = stubGitHubFetch((call) => {
    if (call.url.endsWith("/installation")) return jsonResponse({ id: 777 });
    if (call.url.includes("/access_tokens")) {
      return call.body?.permissions?.contents === "write"
        ? jsonResponse({ message: "not granted" }, 422)
        : jsonResponse({ token: "ghs_read", permissions: { contents: "read", metadata: "read" } });
    }
    return jsonResponse({}, 404);
  });
  try {
    const grant = await mint();
    assert.equal(grant.token, "ghs_read");
    assert.ok(grant.capabilities.includes("github.contents.read") && !grant.capabilities.includes("github.contents.write"));
  } finally { stub.restore(); }

  // 3. Non-GitHub connection, foreign installation (no probing), and uninstalled repository.
  await assert.rejects(() => mint({ ...scopedConnection(), providerId: "slack" }), /github_connection_required/u);
  stub = stubGitHubFetch((call) => call.url.endsWith("/installation") ? jsonResponse({ id: 999 }) : jsonResponse({ token: "ghs_wrong" }));
  try {
    await assert.rejects(() => mint(scopedConnection(), "OtherOrg", "secrets"), { message: "github_installation_not_linked_to_space" });
    assert.equal(stub.calls.some((c) => c.url.includes("/access_tokens")), false);
  } finally { stub.restore(); }

  stub = stubGitHubFetch(() => jsonResponse({ message: "Not Found" }, 404));
  try {
    await assert.rejects(() => mint(), { message: "github_repository_not_installed" });
    assert.equal(stub.calls.some((c) => c.url.includes("/access_tokens")), false);
  } finally { stub.restore(); }

  // 4. Lookup outage (502): rejects same-named repo on different owner, accepts exact owner/repo installation.
  stub = stubGitHubFetch((call) => {
    if (call.url.endsWith("/installation")) return jsonResponse({ message: "unavailable" }, 502);
    if (call.url.includes("/access_tokens")) return jsonResponse({ token: "ghs_other", repositories: [{ full_name: "OtherOrg/xmatrix" }], permissions: { contents: "write", metadata: "read" } });
    return jsonResponse({ full_name: "LambdaLabsHQ/xmatrix" });
  });
  try { await assert.rejects(() => mint(), { message: "github_installation_not_linked_to_space" }); } finally { stub.restore(); }

  stub = stubGitHubFetch((call) => {
    if (call.url.endsWith("/installation")) return jsonResponse({}, 502);
    if (call.url.includes("/app/installations/111/access_tokens")) return jsonResponse({}, 422);
    if (call.url.includes("/app/installations/777/access_tokens")) return jsonResponse({ token: "ghs_right", permissions: { contents: "write", metadata: "read" } });
    if (call.url.includes("/installation/repositories")) return jsonResponse({ repositories: [{ full_name: "lambdalabshq/XMatrix" }] });
    return jsonResponse({}, 404);
  });
  try { assert.equal((await mint(scopedConnection(["111", "777"]))).token, "ghs_right"); } finally { stub.restore(); }

  // 5. Live linker delegation: unlinked, non-admin, or reassigned login refused; current admin succeeds.
  const other = { githubUserId: 5151, login: "former-admin" };
  const answers = { permission: "write", userId: other.githubUserId };
  stub = stubGitHubInstallation({ contents: "write", metadata: "read" }, (call) => {
    if (call.url.endsWith(`/user/${other.githubUserId}`)) return jsonResponse({ id: other.githubUserId, login: other.login });
    if (call.url.endsWith(`/collaborators/${other.login}/permission`)) return jsonResponse({ permission: answers.permission, user: { id: answers.userId, login: other.login } });
    return jsonResponse({}, 404);
  });
  const refused = (e) => e instanceof Error && e.message === "github_repository_not_delegated";
  try {
    await assert.rejects(mint({ ...scopedConnection(), githubLinks: [] }), refused);
    await assert.rejects(mint(scopedConnection(["777"], other.githubUserId)), refused);
    Object.assign(answers, { permission: "admin", userId: 6000 });
    await assert.rejects(mint(scopedConnection(["777"], other.githubUserId)), refused);
    answers.userId = other.githubUserId;
    assert.equal((await mint(scopedConnection(["777"], other.githubUserId))).token, "ghs_scoped");
  } finally { stub.restore(); }
});

test("githubRepositoryTokenRunRefusal binds tokens to live runs on matching machine/channel/execution", () => {
  const principal = { machineId: "machine-1" };
  const makeRun = (o = {}, meta = {}) => ({
    runId: "run-1", channelId: "channel-1", status: "running", ...o,
    metadata: { machineId: "machine-1", executionKey: "exec-1", remoteRepo: "LambdaLabsHQ/xmatrix", ...meta },
  });
  const makeClaim = (o = {}) => ({ channelId: "channel-1", runId: "run-1", executionKey: "exec-1", repository: { owner: "LambdaLabsHQ", repo: "xmatrix" }, ...o });

  for (const [r, p, c, expected] of [
    [makeRun(), principal, makeClaim(), undefined],
    [makeRun(), principal, makeClaim({ repository: { owner: "lambdalabshq", repo: "XMatrix" } }), undefined],
    [makeRun({}, { remoteRepo: "https://github.com/LambdaLabsHQ/xmatrix.git" }), principal, makeClaim(), undefined],
    [makeRun({ status: "stopping" }), principal, makeClaim(), undefined],
    [makeRun({ status: "starting" }), principal, makeClaim(), undefined],
    [makeRun(), principal, makeClaim({ repository: { owner: "LambdaLabsHQ", repo: "norn" } }), undefined],
    [makeRun({}, { remoteRepo: undefined }), principal, makeClaim(), undefined],
    [makeRun(), { machineId: "machine-2" }, makeClaim(), "github_repository_token_run_machine_mismatch"],
    [makeRun({}, { machineId: undefined }), principal, makeClaim(), "github_repository_token_run_machine_mismatch"],
    [makeRun(), principal, makeClaim({ channelId: "channel-2" }), "github_repository_token_run_channel_mismatch"],
    [makeRun(), principal, makeClaim({ executionKey: "exec-2" }), "github_repository_token_run_execution_mismatch"],
  ]) assert.equal(githubRepositoryTokenRunRefusal(r, p, c), expected);

  for (const status of ["stopped", "failed", "exited", "completed", undefined]) {
    assert.equal(githubRepositoryTokenRunRefusal(makeRun({ status }), principal, makeClaim()), "github_repository_token_run_not_live");
  }
  assert.equal(legacyUnboundRepositoryTokenEnabled({ GITHUB_REPOSITORY_TOKEN_LEGACY_UNBOUND_ENABLED: "true" }), true);
  for (const v of [undefined, "", "false", "1", "TRUE"]) {
    assert.equal(legacyUnboundRepositoryTokenEnabled({ GITHUB_REPOSITORY_TOKEN_LEGACY_UNBOUND_ENABLED: v }), false);
  }
});

test("GitHub write actions (actions rerun/dispatch, PR merge, code-scanning subscribe) enforce manifest, allowlists, inputs, and live permissions", async () => {
  const manifest = githubProviderManifest();
  for (const id of ["rerun_failed_jobs", "dispatch_workflow", "comment", "create_issue", "close_issue", "reopen_issue", "review", "merge"]) {
    assert.equal(manifest.actions.find((a) => a.id === id).effect, "write", id);
  }
  assert.equal(manifest.connectionMetadata.some((f) => f.id === "mergeWriteChannelId"), false);
  assert.equal(isGitHubConnectorCommand("@github:merge:LambdaLabsHQ/xmatrix:#42"), true);
  assert.deepEqual(subscriptionDomain.githubRequiredCapabilities(["code-scanning"]), ["github.code_scanning.read"]);

  const actionsConn = githubConnection({
    scopes: ["actions:write"], capabilities: ["github.actions.write"],
    metadata: { installationIds: ["777"], actionsWorkflowIds: ["production-release-request.yml"] },
  });
  const ctx = (actionId, body, connection = actionsConn) => githubActionContext(GITHUB_APP_ENV, { actionId, body, connection });
  const stubActions = (perms) => stubGitHubInstallation(perms, (call) =>
    call.method === "POST" ? jsonResponse(undefined, 204) : jsonResponse({ id: 1, full_name: "LambdaLabsHQ/xmatrix" }));

  for (const [perms, allowed] of [[{ metadata: "read", security_events: "read" }, true], [{ metadata: "read" }, false]]) {
    const stub = stubActions(perms);
    try {
      const res = await executeAppConnectorProviderAction(ctx("subscribe", "@github:subscribe:LambdaLabsHQ/xmatrix code-scanning", githubConnection({ capabilities: ["github.code_scanning.read"] })));
      assert.equal(res.capabilities.includes("github.code_scanning.read"), allowed);
    } finally { stub.restore(); }
  }

  let stub = stubActions({ metadata: "read", actions: "write" });
  try {
    const rerun = await executeAppConnectorProviderAction(ctx("rerun_failed_jobs", "@github:rerun_failed_jobs:LambdaLabsHQ/xmatrix:33849821375"));
    assert.equal(rerun.type, "github_actions_failed_jobs_rerun");
    assert.equal(stub.calls.find((c) => c.url.endsWith("/actions/runs/33849821375/rerun-failed-jobs"))?.method, "POST");
    assert.deepEqual(stub.calls.find((c) => c.url.includes("/access_tokens"))?.body, { repositories: ["xmatrix"] });

    const disp = await executeAppConnectorProviderAction(ctx("dispatch_workflow", '@github:dispatch_workflow:LambdaLabsHQ/xmatrix:production-release-request.yml:main {"version_tag":"xmatrix-v0.16.163","dry_run":false}'));
    assert.equal(disp.type, "github_workflow_dispatched");
    assert.deepEqual(stub.calls.find((c) => c.url.endsWith("/actions/workflows/production-release-request.yml/dispatches"))?.body,
      { ref: "main", inputs: { version_tag: "xmatrix-v0.16.163", dry_run: false } });
  } finally { stub.restore(); }

  // Invalid inputs & disallowed workflow fail before calling GitHub.
  for (const [body, expected] of [
    ['@github:dispatch_workflow:LambdaLabsHQ/xmatrix:production-release-request.yml:main {"nested":{"unsafe":true}}', { type: "terminal", status: "failed", reason: "invalid_github_workflow_inputs" }],
    ["@github:dispatch_workflow:LambdaLabsHQ/xmatrix:production-release.yml:xmatrix-v0.16.163", { type: "terminal", status: "blocked", reason: "github_workflow_not_allowed" }],
  ]) {
    stub = stubActions({ metadata: "read", actions: "write" });
    try {
      assert.deepEqual(await executeAppConnectorProviderAction(ctx("dispatch_workflow", body)), expected);
      assert.equal(stub.calls.length, 0);
    } finally { stub.restore(); }
  }

  stub = stubActions({ metadata: "read", actions: "read" });
  try {
    assert.deepEqual(await executeAppConnectorProviderAction(ctx("rerun_failed_jobs", "@github:rerun_failed_jobs:LambdaLabsHQ/xmatrix:33849821375")),
      { type: "terminal", status: "blocked", reason: "missing_capabilities:github.actions.write", repository: { owner: "LambdaLabsHQ", repo: "xmatrix" } });
    assert.equal(stub.calls.some((c) => c.url.includes("/rerun-failed-jobs")), false);
  } finally { stub.restore(); }

  // Merge action (success + missing pull_requests:write).
  const stubMerge = (perms) => stubGitHubInstallation(perms, (call) => {
    if (call.url.endsWith("/issues/42")) return jsonResponse({ number: 42, title: "Merge", state: "open", html_url: "https://github.com/LambdaLabsHQ/xmatrix/pull/42", pull_request: { url: "https://api.github.com/repos/LambdaLabsHQ/xmatrix/pulls/42" } });
    if (call.url.includes("/issues/42/comments") || call.url.includes("/pulls/42/files")) return jsonResponse([]);
    if (call.url.endsWith("/pulls/42") && call.method === "GET") return jsonResponse({ html_url: "https://github.com/LambdaLabsHQ/xmatrix/pull/42", state: "open", merged: false, mergeable: true, base: { ref: "main", sha: "b" }, head: { ref: "fix", sha: "h" } });
    if (call.url.endsWith("/pulls/42/merge") && call.method === "PUT") return jsonResponse({ merged: true, sha: "merge-sha", message: "Merged" });
    return jsonResponse({});
  });
  stub = stubMerge({ metadata: "read", issues: "read", pull_requests: "write" });
  try {
    const res = await executeAppConnectorProviderAction(githubActionContext(GITHUB_APP_ENV, { actionId: "merge", actionLabel: "Merge pull request", body: "@github:merge:LambdaLabsHQ/xmatrix:#42 squash" }));
    assert.equal(res.type, "github_pull_request_merged");
    assert.deepEqual(res.merge, { merged: true, method: "squash", sha: "merge-sha", message: "Merged" });
    assert.deepEqual(stub.calls.find((c) => c.url.endsWith("/pulls/42/merge"))?.body, { merge_method: "squash" });
  } finally { stub.restore(); }

  stub = stubMerge({ metadata: "read", issues: "read", pull_requests: "read" });
  try {
    assert.deepEqual(await executeAppConnectorProviderAction(githubActionContext(GITHUB_APP_ENV, { actionId: "merge", actionLabel: "Merge pull request", body: "@github:merge:LambdaLabsHQ/xmatrix:#42" })),
      { type: "terminal", status: "blocked", reason: "missing_capabilities:github.pull_requests.write", repository: { owner: "LambdaLabsHQ", repo: "xmatrix" } });
    assert.equal(stub.calls.some((c) => c.url.endsWith("/pulls/42/merge")), false);
  } finally { stub.restore(); }
});

test("connector refusal receipts guide reconnect for unlinked installations and avoid reconnect cards for uninstalled repos", async () => {
  const receiptFor = async (body, handler) => {
    const receipts = [], recorded = [], finalized = [];
    const support = await loadCommonJsSourceModule(new URL("../src/connectors/command-support.ts", import.meta.url), (name) => ({
      "@xmatrix/protocol": protocol,
      "@xmatrix/db": { ControlError },
      "../command-result": { recordCommandResult: async (_env, input) => void recorded.push(input) },
      "../product-message-append": { dispatchProductMessageAppend: async (_env, _ch, input) => (receipts.push(input), new Response(null, { status: 200 })) },
    })[name] ?? {});
    const adapter = await loadCommonJsSourceModule(new URL("../src/product-github-connector-authority-adapter.ts", import.meta.url), (name) => ({
      "@xmatrix/protocol": protocol,
      "./app-connectors": appConnectors,
      "./apps": { appCommand: async (_e, cmd, input) => { if (cmd === "finalize-execution") finalized.push(input); }, usableAppConnections: async () => [githubConnection()], listAppSourceRelations: async () => [], CONNECTED_APPS_NEED_MEMBER: "members only" },
      "./space-reads": { getChannel: async () => ({ channel: { spaceId: "space-1" } }) },
      "./connectors/connector-commands": { connectionActionRefusal: async () => undefined },
      "./connectors/command-support": support,
      "./github-subscription-domain": subscriptionDomain,
    })[name] ?? assert.fail(`unexpected import ${name}`));
    const stub = stubGitHubFetch(handler);
    try {
      await adapter.dispatchProductGitHubConnectorAfterAuthorityMessage({ env: GITHUB_APP_ENV, channelId: "channel-1", messageId: "message-1", actorUserId: "owner", body });
    } finally { stub.restore(); }
    assert.equal(receipts.length, 0);
    const owned = recorded[0].entry.connectorReceipt;
    return {
      entries: protocol.parseConnectorReceipt(owned.body),
      fixes: protocol.connectorReceiptFixesOf(owned.fixes ? { [protocol.CONNECTOR_RECEIPT_FIXES_KEY]: owned.fixes } : {}),
      finalized,
    };
  };

  const unlinked = await receiptFor("@github:subscribe:OtherOrg/secrets\n@github:subscribe:OtherOrg/more",
    (c) => c.url.endsWith("/installation") ? jsonResponse({ id: 999 }) : jsonResponse({}, 500));
  assert.match(unlinked.entries[0].detail, /OtherOrg\/secrets.*Space admin .*Apps → GitHub.*links OtherOrg.*github\.com alone does not link/su);
  assert.match(unlinked.entries[1].detail, /OtherOrg\/more/u);
  assert.deepEqual(unlinked.fixes, [{ providerId: "github", actionId: "subscribe", remedy: { kind: "reconnect" } }]);
  assert.deepEqual(unlinked.finalized.map((i) => i.reason), ["github_installation_not_linked_to_space", "github_installation_not_linked_to_space"]);

  const uninstalled = await receiptFor("@github:subscribe:LambdaLabsHQ/typo",
    (c) => c.url.endsWith("/installation") ? jsonResponse({ message: "Not Found" }, 404) : jsonResponse({}, 500));
  assert.match(uninstalled.entries[0].detail, /not installed on LambdaLabsHQ\/typo, or that repository does not exist/u);
  assert.deepEqual(uninstalled.fixes, []);
});

test("GitHub Connect authorization verifies admin reach, initiator identity, fresh grants, and anonymous handoff", async () => {
  const { completeGitHubConnectAuthorization, githubConnectAuthorizeUrl, githubGrant, githubGrantInstallationIds, isGitHubConnectState, handoffGitHubConnectAuthorization } = authorization;
  const stateOf = (u) => new URL(u).searchParams.get("state");
  const withOAuthGitHub = async (reachable, run, viewer = "the-admin") => {
    const insts = reachable.map((e) => typeof e === "string" ? { id: e, type: "User", login: viewer, repositories: [] } : e);
    const orig = globalThis.fetch;
    const reqs = [];
    globalThis.fetch = async (url, init = {}) => {
      const target = String(url);
      reqs.push({ url: target, body: init.body ? JSON.parse(init.body) : undefined });
      if (target === "https://github.com/login/oauth/access_token") return Response.json({ access_token: "user-token" });
      if (target === "https://api.github.com/user") return Response.json({ login: viewer, id: 9001 });
      if (target.startsWith("https://api.github.com/user/installations?")) return Response.json({ installations: insts.map(({ id, type, login }) => ({ id: Number(id), account: { login, type } })) });
      const minted = target.match(/\/app\/installations\/(\d+)\/access_tokens$/u);
      if (minted) return Response.json({ token: `installation-${minted[1]}` });
      const covering = insts.find(({ id }) => new Headers(init.headers).get("authorization") === `Bearer installation-${id}`);
      if (target.startsWith("https://api.github.com/installation/repositories?") && covering) return Response.json({ total_count: covering.repositories.length, repositories: [] });
      const listed = insts.find(({ id }) => target.startsWith(`https://api.github.com/user/installations/${id}/repositories?`));
      if (listed) {
        const seen = listed.repositories.map((r, i) => ({ ...r, id: i + 1 })).filter((r) => r.visible !== false);
        return Response.json({ total_count: seen.length, repositories: seen.map(({ id, admin }) => ({ id, permissions: { admin } })) });
      }
      return new Response("not found", { status: 404 });
    };
    try { return await run(reqs); } finally { globalThis.fetch = orig; }
  };
  const cb = async (state, query = "code=the-code", userId = "admin") => {
    const links = [], confirmed = [];
    const response = await completeGitHubConnectAuthorization(AUTH_ENV,
      new Request(`https://hub.test/api/auth/callback/github?${query}&state=${encodeURIComponent(state)}`),
      { link: async (...a) => (links.push(a), true), confirm: async (...a) => void confirmed.push(a) },
      { userId, authorizeSpace: async () => {} });
    return { response, links, confirmed, location: new URL(response.headers.get("location")) };
  };

  const authUrl = new URL(await githubConnectAuthorizeUrl(AUTH_ENV, { spaceId: "space-1", userId: "admin" }));
  assert.equal(authUrl.origin + authUrl.pathname, "https://github.com/login/oauth/authorize");
  assert.equal(isGitHubConnectState(authUrl.searchParams.get("state")), true);
  assert.equal(isGitHubConnectState("better-auth-random-state"), false);

  const state = stateOf(authUrl);
  await withOAuthGitHub(["111", "222"], async (reqs) => {
    const { location, links, confirmed } = await cb(state);
    assert.equal(location.searchParams.get("github"), "authorized");
    assert.deepEqual(links, []);
    assert.deepEqual(confirmed, [["space-1", "admin", 9001, ["111", "222"]]]);
    const grant = location.searchParams.get("grant");
    assert.deepEqual(await githubGrant(AUTH_ENV, grant, { spaceId: "space-1", userId: "admin" }), { installationIds: ["111", "222"], githubUserId: 9001 });
    assert.equal(await githubGrantInstallationIds(AUTH_ENV, grant, { spaceId: "space-2", userId: "admin" }), undefined);
    assert.equal(await githubGrantInstallationIds(AUTH_ENV, grant, { spaceId: "space-1", userId: "other" }), undefined);
    assert.equal(reqs[0].body.code, "the-code");

    // Declined, forged, or grant-as-state link nothing.
    assert.equal((await cb(state, "error=access_denied")).location.searchParams.get("github"), "cancelled");
    assert.equal((await cb(`${state.slice(0, -2)}xx`)).location.toString(), "https://app.test/connect/github?github=failed");
    assert.equal((await cb(`xmgh.${grant}`)).location.toString(), "https://app.test/connect/github?github=failed");

    // Fresh install & update link when reachable.
    const fresh = (setupAction) => githubConnectAuthorizeUrl(AUTH_ENV, { spaceId: "space-1", userId: "admin", installation: { id: "222", setupAction } });
    const inst = await cb(stateOf(await fresh("install")));
    assert.equal(inst.location.searchParams.get("github"), "connected");
    assert.deepEqual(inst.links, [["space-1", "admin", "222", 9001]]);
    assert.equal((await cb(stateOf(await fresh("update")))).location.searchParams.get("github"), "updated");
  });

  // Org with partial admin or invisible repos is refused; full admin org is granted.
  const acme = (repositories) => ({ type: "Organization", login: "acme", repositories });
  await withOAuthGitHub([
    { id: "333", ...acme([{ admin: true }, { admin: false }]) },
    { id: "444", ...acme([{ admin: true }, { admin: true }]) },
    { id: "555", ...acme([{ admin: true }, { admin: true, visible: false }]) },
    { id: "666", type: "User", login: "someone-else", repositories: [] },
  ], async () => {
    const grant = (await cb(state)).location.searchParams.get("grant");
    assert.deepEqual(await githubGrantInstallationIds(AUTH_ENV, grant, { spaceId: "space-1", userId: "admin" }), ["444"]);
    for (const id of ["333", "555", "666"]) {
      const res = await cb(stateOf(await githubConnectAuthorizeUrl(AUTH_ENV, { spaceId: "space-1", userId: "admin", installation: { id, setupAction: "update" } })));
      assert.equal(res.location.searchParams.get("github"), "failed");
    }
  });

  // Cross-user callback rejected before touching GitHub; legacy grant versions rejected; anonymous callback hands off without code exchange.
  for (const installation of [{ id: "222", setupAction: "install" }, undefined]) {
    const s = stateOf(await githubConnectAuthorizeUrl(AUTH_ENV, { spaceId: "space-1", userId: "admin", installation }));
    await withOAuthGitHub(["111", "222"], async (reqs) => {
      assert.equal((await cb(s, "code=other", "other-person")).location.searchParams.get("github"), "failed");
      assert.deepEqual(reqs, []);
    });
  }
  for (const purpose of ["github-grant", "github-grant:v2", "github-grant:v3"]) {
    const legacy = await signGitHubAppState({ purpose, spaceId: "space-1", userId: "admin", installationIds: ["111"], expiresAt: Date.now() + 60_000 }, AUTH_ENV.GITHUB_APP_CLIENT_SECRET);
    assert.equal(await githubGrantInstallationIds(AUTH_ENV, legacy, { spaceId: "space-1", userId: "admin" }), undefined);
  }
  await withOAuthGitHub(["111"], async (reqs) => {
    const res = await handoffGitHubConnectAuthorization(AUTH_ENV, new Request(`https://hub.test/api/auth/callback/github?code=private-code&state=${encodeURIComponent(state)}&installation_id=999`));
    const target = new URL(res.headers.get("location"));
    assert.equal(target.origin + target.pathname, "https://app.test/connect/oauth");
    assert.deepEqual(Object.fromEntries(target.searchParams), { state, code: "private-code" });
    assert.deepEqual(reqs, []);
  });
});

test("GitHub installation ownership routes (setup, link, patch, disconnect, list, unlink, paging, config error)", async () => {
  const env = { GITHUB_APP_CLIENT_SECRET: "app-secret" };
  const fixture = ({ granted = ["111"], stored = ["111"], confirmed = [], listed = [], status = "configured", statePayload = { spaceId: "space-1", userId: "admin" }, checkFails = false } = {}) => {
    const upserts = [], checks = [], authorizations = [], credentialPuts = [], records = [], armed = [];
    const app = new Hono();
    loadManagementRoutes((name) => ({
      hono: { Hono },
      "./apps": {
        upsertAppConnection: async (_e, i) => (upserts.push(i), { connection: {} }),
        recordGitHubInstallationLinks: async (_e, i) => (records.push(i), i.installationIds),
        listAppConnections: async () => listed,
        findAppConnection: async () => ({ providerId: "github", status, metadata: { installationIds: stored, repository: "org/repo" }, githubLinks: confirmed.map((installationId) => ({ installationId, githubUserId: 77 })) }),
      },
      "./app-connection-check": { checkAppConnection: async (_e, i) => { checks.push({ spaceId: i.spaceId, providerId: i.providerId, userId: i.userId }); if (checkFails) throw new Error("down"); } },
      "./app-connectors": { githubConnectionInstallationIds, describeGitHubInstallation: async (_e, id) => id === "404" ? undefined : { installationId: id, login: `org-${id}`, type: "Organization" } },
      "./github-connect-authorization": {
        githubConnectAuthorizeUrl: async (_e, i) => (authorizations.push(i), `https://github.test/authorize?installation=${i.installation?.id ?? ""}`),
        githubConnectReturnUrl: (_e, out, t = {}) => `https://xmatrix.test/connect/github?github=${out}${t.spaceId ? `&space=${t.spaceId}` : ""}`,
        githubGrantInstallationIds: async (_e, g, i) => g === "grant" && i.spaceId === "space-1" && i.userId === "admin" ? granted : undefined,
        githubGrant: async (_e, g, i) => g === "grant" && i.spaceId === "space-1" && i.userId === "admin" ? { installationIds: granted, githubUserId: 77 } : undefined,
      },
      "./deployment-origins": { appOrigin: () => "https://xmatrix.test" },
      "./connectors/forget-grant": { forgetConnectionGrant: async (_e, i) => void credentialPuts.push(i) },
      "./connectors/oauth": { grantFieldsForgottenOnDisconnect },
      "./connectors/result-retention": { armAppResultRetention: async (_e, s, p) => void armed.push([s, p]) },
      "./index-shared": {
        verifyGitHubAppState: async (s) => s === "signed" ? statePayload : null,
        requireAuth: async () => ({ id: "admin" }), requireHumanAuth: (u) => u, productCommandId: () => "command",
        jsonErrors: async (c, run) => { try { return await run(); } catch (err) { return c.json({ error: err.message }, 500); } },
      },
    })[name] ?? {}).registerIndexRoutesAuthSpaceManagement(app);
    return {
      app, upserts, checks, authorizations, credentialPuts, records, armed,
      setup: (id, action = "install") => app.request(`/api/apps/github/setup?state=signed&installation_id=${id}&setup_action=${action}`, {}, env),
      patch: (body, provider = "github") => app.request(`/api/spaces/space-1/app-connections/${provider}`, { method: "PATCH", headers: { "content-type": "application/json" }, body: JSON.stringify({ providerId: provider, ...body }) }, env),
      link: (installationId, grant = "grant") => app.request("/api/spaces/space-1/app-connections/github/installations", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ installationId, grant }) }, env),
      list: (grant) => app.request(`/api/spaces/space-1/app-connections/github/installations${grant ? `?grant=${grant}` : ""}`, {}, env),
      unlink: (id) => app.request(`/api/spaces/space-1/app-connections/github/installations/${id}`, { method: "DELETE" }, env),
    };
  };
  const outcome = (r) => new URL(r.headers.get("location")).searchParams.get("github");

  const f1 = fixture();
  assert.equal((await f1.setup("999", "update")).headers.get("location"), "https://github.test/authorize?installation=999");
  assert.equal(outcome(await f1.setup("111", "request")), "pending");
  assert.equal(outcome(await f1.setup("111", "other")), "cancelled");
  assert.equal(outcome(await fixture({ statePayload: { purpose: "github-grant", spaceId: "space-1", userId: "admin" } }).setup("111")), "failed");

  const f2 = fixture({ granted: ["222"] });
  assert.deepEqual(await Promise.all([f2.link("222", null), f2.link("222", "bad"), f2.link("999"), f2.link("../1")].map((p) => p.then((r) => r.status))), [409, 409, 403, 400]);
  assert.equal((await f2.link("222")).status, 200);
  assert.deepEqual(f2.upserts[0].body.scopes, ["metadata:read", "issues:read"]);
  assert.deepEqual(f2.records, [{ spaceId: "space-1", actorUserId: "admin", githubUserId: 77, installationIds: ["222"] }]);
  assert.deepEqual(f2.checks, [{ spaceId: "space-1", providerId: "github", userId: "admin" }]);
  assert.equal((await fixture({ granted: ["222"], checkFails: true }).link("222")).status, 200);

  // Append-only link & reconnect-after-disconnect preserve scopes.
  const f3 = fixture({ granted: ["111", "222"], listed: [{ providerId: "github", status: "configured", scopes: ["metadata:read"], metadata: { installationIds: ["111"], repository: "org/repo" } }] });
  assert.equal((await f3.link("222")).status, 200);
  assert.equal((await f3.link("222")).status, 200);
  assert.equal(new Set(f3.upserts.map((u) => u.commandId)).size, 2);
  assert.equal("metadata" in f3.upserts[0].body, false);
  const f4 = fixture({ granted: ["222"], listed: [{ providerId: "github", status: "disconnected", scopes: ["contents:write"], metadata: { installationIds: ["111"], repository: "org/repo" } }] });
  assert.equal((await f4.link("222")).status, 200);
  assert.deepEqual(f4.upserts[0].body.metadata, { repository: "org/repo" });
  assert.equal("scopes" in f4.upserts[0].body, false);

  // Patch validation, disconnect, and Google grant forget + retention arming.
  const f5 = fixture({ stored: ["111"] });
  assert.equal((await f5.patch({ metadataAppend: { installationIds: "999" } })).status, 400);
  assert.equal((await f5.patch({ metadata: { installationIds: ["111", "999"] } })).status, 400);
  assert.equal((await f5.patch({ metadata: { installationId: "999" } })).status, 400);
  assert.notEqual((await f5.patch({ metadata: { installationIds: ["111"], repository: "org/repo" } })).status, 400);
  assert.equal((await f5.patch({ status: "disconnected" })).status, 200);
  assert.deepEqual(f5.upserts.at(-1).body.metadata, { repository: "org/repo" });
  assert.equal((await f5.patch({ status: "disconnected" }, "gcp")).status, 200);
  assert.deepEqual(f5.credentialPuts, [{ spaceId: "space-1", providerId: "gcp", actorUserId: "admin" }]);
  assert.deepEqual(f5.armed, [["space-1", "github"], ["space-1", "gcp"]]);

  // List & unlink.
  const f6 = fixture({ stored: ["111", "404"], confirmed: ["111"], granted: ["111", "222"] });
  const unauthList = await (await f6.list()).json();
  assert.deepEqual(unauthList.linked.map((i) => [i.installationId, i.login, i.confirmed]), [["111", "org-111", true], ["404", "Installation 404", false]]);
  assert.deepEqual((await (await f6.list("grant")).json()).available.map((i) => i.installationId), ["222"]);
  assert.deepEqual((await (await fixture({ stored: ["111"], granted: ["111"], status: "disconnected" }).list("grant")).json()).linked, []);
  const fTwo = fixture({ stored: ["111", "222"] });
  assert.equal((await fTwo.unlink("999")).status, 404);
  assert.equal((await fTwo.unlink("111")).status, 200);
  assert.deepEqual(fTwo.upserts[0].body.metadata.installationIds, ["222"]);
  const fOne = fixture({ stored: ["111"] });
  assert.equal((await fOne.unlink("111")).status, 200);
  assert.equal(fOne.upserts[0].body.status, "disconnected");

  // Missing GitHub App config reports exact unset vars.
  const missing = await f1.app.request("/api/apps/github/install?spaceId=space-1&mode=add", {},
    { GITHUB_APP_ID: "42", GITHUB_APP_CLIENT_SECRET: "secret", GITHUB_APP_PRIVATE_KEY: "key", GITHUB_APP_SLUG: " " });
  assert.equal(missing.status, 503);
  assert.deepEqual(await missing.json(), { error: "GitHub App is not configured: GITHUB_APP_CLIENT_ID, GITHUB_APP_SLUG unset" });

  // Paging user installations drops malformed entries and unsafe avatar URLs.
  const origFetch = globalThis.fetch;
  globalThis.fetch = async (url) => {
    const page = Number(new URL(String(url)).searchParams.get("page"));
    return Response.json({
      installations: page === 1
        ? Array.from({ length: 100 }, (_, i) => ({ id: i + 1, account: { login: `a${i}` } }))
        : [
            { id: 7000, repository_selection: "all", account: { login: "yiming", type: "User", avatar_url: "https://avatars.githubusercontent.com/u/1" } },
            { id: 8000, account: { login: "LambdaLabsHQ", type: "Organization", avatar_url: "javascript:alert(1)" } },
            { id: "x", account: { login: "broken" } },
          ],
    });
  };
  try {
    const accounts = await listGitHubUserInstallations({}, "user-token");
    assert.equal(accounts.length, 102);
    assert.deepEqual(accounts.slice(100), [
      { installationId: "7000", login: "yiming", type: "User", avatarUrl: "https://avatars.githubusercontent.com/u/1", repositorySelection: "all" },
      { installationId: "8000", login: "LambdaLabsHQ", type: "Organization" },
    ]);
  } finally { globalThis.fetch = origFetch; }
});

test("repository catalog completion orders by push activity, verifies live linker ownership, bounds concurrency, and busts edge cache by version", async (t) => {
  const repo = (f) => ({
    id: f.id, name: f.name, full_name: `${f.owner}/${f.name}`, private: f.private === true, archived: f.archived === true,
    description: f.description, pushed_at: f.pushed_at, updated_at: f.updated_at,
    owner: { login: f.owner, id: f.ownerId, type: f.ownerType },
  });
  const stubCatalog = (repositories, answer = githubLinkerAnswer) => {
    const orig = globalThis.fetch;
    globalThis.fetch = async (input) => {
      const url = typeof input === "string" ? input : input.url;
      const custom = await answer(url);
      if (custom) return custom;
      if (url.includes("/access_tokens")) return jsonResponse({ token: "ghs_catalog", permissions: { metadata: "read" } });
      if (url.includes("/installation/repositories")) {
        const listed = typeof repositories === "function" ? repositories() : repositories;
        return jsonResponse({ repositories: listed, total_count: listed.length });
      }
      return jsonResponse({}, 404);
    };
    return { restore: () => { globalThis.fetch = orig; } };
  };
  const linkerAnswer = (linker, permFor) => (url) => {
    if (url.endsWith(`/user/${linker.githubUserId}`)) return jsonResponse({ id: linker.githubUserId, login: linker.login });
    if (url.endsWith(`/collaborators/${linker.login}/permission`)) return jsonResponse({ permission: permFor(url), user: { id: linker.githubUserId, login: linker.login } });
  };

  const catalog = [
    repo({ id: 1, owner: "ZebraOrg", name: "alpha", pushed_at: "2026-01-01T00:00:00Z" }),
    repo({ id: 2, owner: "LambdaLabsHQ", name: "zebra", pushed_at: "2026-08-16T12:00:00Z" }),
    repo({ id: 3, owner: "LambdaLabsHQ", name: "model-gateway", pushed_at: "2026-08-01T00:00:00Z", private: true, description: "Routes inference" }),
    repo({ id: 4, owner: "LambdaLabsHQ", name: "old-notes", updated_at: "2026-07-15T00:00:00Z" }),
    repo({ id: 5, owner: "LambdaLabsHQ", name: "archived-lib", pushed_at: "2026-08-17T00:00:00Z", archived: true }),
  ];
  let stub = stubCatalog(catalog);
  try {
    const targets = await spaceLaunchTargetRepositories(GITHUB_APP_ENV, githubConnection());
    assert.deepEqual(targets.map((r) => r.value), ["LambdaLabsHQ/zebra", "LambdaLabsHQ/model-gateway", "LambdaLabsHQ/old-notes", "ZebraOrg/alpha"]);
    assert.equal(targets.find((r) => r.private).description, "Routes inference");
    assert.deepEqual((await resolveAppConnectorCompletionOptions(GITHUB_APP_ENV, githubConnection(), "github-repositories", "LambdaLabsHQ")).map((o) => o.value),
      ["zebra", "model-gateway", "old-notes"]);
    assert.deepEqual((await resolveAppConnectorCompletionOptions(GITHUB_APP_ENV, githubConnection(), "github-organizations")).map((o) => o.value),
      ["LambdaLabsHQ", "ZebraOrg"]);
  } finally { stub.restore(); }

  // Personal ownership by stable ID vs non-admin/transferred repos.
  const linker = { githubUserId: 93939, login: "renamed-owner" };
  const checked = [];
  stub = stubCatalog([
    repo({ id: 1, owner: "old-login", ownerId: linker.githubUserId, ownerType: "User", name: "owned" }),
    repo({ id: 2, owner: linker.login, ownerId: 222, ownerType: "User", name: "transferred" }),
    repo({ id: 3, owner: linker.login, ownerId: linker.githubUserId, ownerType: "Organization", name: "org" }),
    repo({ id: 4, owner: linker.login, name: "missing-owner-proof" }),
    repo({ id: 5, owner: "audit-org", name: "permitted", private: true }),
    repo({ id: 6, owner: "old-login", ownerId: linker.githubUserId, ownerType: "User", name: "archived", archived: true }),
  ], linkerAnswer(linker, (url) => { checked.push(url.split("/")[5]); return url.includes("/repos/audit-org/permitted/") ? "admin" : "read"; }));
  try {
    const conn = githubConnection({ githubLinks: [{ installationId: "777", githubUserId: linker.githubUserId }] });
    assert.deepEqual((await spaceLaunchTargetRepositories(GITHUB_APP_ENV, conn)).map((r) => r.value).sort(), ["audit-org/permitted", "old-login/owned"]);
    assert.deepEqual(checked.sort(), ["missing-owner-proof", "org", "permitted", "transferred"]);
    assert.equal(await spaceLaunchTargetRepositories(GITHUB_APP_ENV, { ...conn, githubLinks: [] }).catch((e) => e.message), "github_repository_not_delegated");
  } finally { stub.restore(); }

  // Bounded concurrency: slow first repo does not block remaining workers.
  let releaseSlow;
  const slow = new Promise((resolve) => { releaseSlow = resolve; });
  let active = 0, peak = 0;
  const seen = [];
  const batch = Array.from({ length: 24 }, (_, id) => repo({ id, owner: "org", name: `repo-${id}` }));
  stub = stubCatalog(batch, async (url) => {
    if (url.includes("/collaborators/")) {
      const name = url.split("/")[5];
      seen.push(name);
      active += 1; peak = Math.max(peak, active);
      if (name === "repo-0") await slow;
      active -= 1;
    }
    return githubLinkerAnswer(url);
  });
  const pending = spaceLaunchTargetRepositories(GITHUB_APP_ENV, githubConnection());
  try {
    for (let i = 0; i < 100 && !seen.includes("repo-23"); i += 1) await new Promise((r) => setTimeout(r, 1));
    assert.ok(seen.includes("repo-23") && peak <= 8);
  } finally {
    releaseSlow();
    assert.equal((await pending).length, 24);
    stub.restore();
  }

  // Edge cache keyed by zone origin and busted by connection version.
  const saved = new Map();
  const prevCaches = Object.getOwnPropertyDescriptor(globalThis, "caches");
  t.after(() => { if (prevCaches) Object.defineProperty(globalThis, "caches", prevCaches); else delete globalThis.caches; });
  globalThis.caches = { open: async () => ({ match: async (k) => saved.get(k.url)?.clone(), put: async (k, r) => void saved.set(k.url, r.clone()) }) };
  let administers = true, catalogs = 0;
  stub = stubCatalog(() => (catalogs += 1, [repo({ id: 1, owner: "org", name: "private", private: true })]), async (url) => {
    const ans = githubLinkerAnswer(url);
    if (url.includes("/collaborators/") && !administers) return jsonResponse({ ...(await ans.json()), permission: "read" });
    return ans;
  });
  t.after(() => stub.restore());
  const cacheEnv = { ...GITHUB_APP_ENV, HUB_URL: "https://xmatrix-hub.xmatrix.sh" };
  const conn = githubConnection({ version: 1 });
  const first = await spaceLaunchTargetRepositories(cacheEnv, conn);
  assert.equal([...saved.keys()].every((u) => new URL(u).origin === "https://xmatrix-hub.xmatrix.sh"), true);
  assert.deepEqual(await spaceLaunchTargetRepositories(cacheEnv, conn), first);
  assert.equal(catalogs, 1);
  administers = false;
  assert.deepEqual(await spaceLaunchTargetRepositories(cacheEnv, { ...conn, version: 2 }), []);
  assert.equal(catalogs, 2);
});
