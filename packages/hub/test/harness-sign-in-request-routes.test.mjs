import assert from "node:assert/strict";
import test from "node:test";
import { Hono } from "hono";

import { ControlError, readHarnessActionStatus, readRecentHarnessActions } from "@xmatrix/db";
import {
  AGENT_PRESETS,
  HARNESS_ACTION_CLAIM_TTL_MS,
  HARNESS_ACTION_SETTLE_MS,
  HARNESS_ACTION_TIMEOUT_MS,
  QUESTIONNAIRE_STATE_ANNOTATION_NAMESPACE,
  harnessSignedOutNoticeOf,
  questionnaireStateOf,
  sha256HexSync,
} from "@xmatrix/protocol";
import { settleQuestionnaireInPlace } from "../src/command-result.ts";
import { harnessRegistryForConnect } from "../src/harness-registry-delivery.ts";
import {
  RELAY_RUNTIME_HARNESS_RELEASE_WATCH_PATH,
  answerHarnessReleaseWatch,
  fetchLatestVersion,
  latestVersionFromBody,
  latestVersionUrl,
  watchHarnessReleases,
  watchHarnessReleasesBesidePostgres,
} from "../src/harness-release-watch.ts";
import { registerHarnessActionRoutes } from "../src/index-routes-harness-actions.ts";
import { registerHarnessSignInRequestRoutes } from "../src/index-routes-harness-sign-in-requests.ts";
import { postgresMessageAppend } from "../src/postgres-message-authority.ts";
import { questionnaireAnswerTarget, settledQuestionnaireRefusal } from "../src/questionnaire-answer.ts";
import { channelInstanceSession, recordingAgentInstancePort } from "./support/agent-instance-port.mjs";

const CONTROL_ID = "harness:00000000-0000-4000-8000-000000000000";
const RUN = { ownerUserId: "owner", agentName: "claude", runId: "run", channelId: "channel", machineId: "machine:a" };
const inventory = (items) => ({ harnesses: { schemaVersion: 1, capturedAt: "2026-10-31T20:00:00.000Z", items } });
const BASE_DAEMON = {
  id: "daemon:a", userId: "owner", email: "owner@example.test", machineId: "machine:a",
  machineName: "srv", hostId: "host-a", status: "online",
  metadata: inventory([{ id: "antigravity", installed: true, probeStatus: "ok", version: "1.4.12", login: "signed_out" }]),
};

const postJson = (app, path, body) => app.request(path, {
  method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(body),
}, {});

function signInRoute(user, daemons = [BASE_DAEMON], appendImpl) {
  const appended = [];
  const app = new Hono();
  registerHarnessSignInRequestRoutes(app, {
    authenticate: async () => user,
    daemons: async () => daemons,
    append: appendImpl ?? (async (_env, channelId, append) => { appended.push({ channelId, append }); return {}; }),
  });
  return { appended, post: (body) => postJson(app, "/api/harness-sign-in-requests", body) };
}

function actionRoute(user, { daemons = [BASE_DAEMON], refusal, status } = {}) {
  const calls = [];
  const app = new Hono();
  registerHarnessActionRoutes(app, {
    authenticate: async () => user,
    daemons: async () => daemons,
    issue: async (_env, input) => { calls.push({ name: "issue", input }); if (refusal) throw refusal; return { ok: true }; },
    status: async (_env, ownerUserId, controlId) => {
      calls.push({ name: "status", input: { ownerUserId, controlId } });
      return status ?? { controlId, presetId: "claude", action: "update", status: "running" };
    },
    recent: async (_env, ownerUserId, machineId) => {
      calls.push({ name: "recent", input: { ownerUserId, machineId } });
      return [{ controlId: CONTROL_ID, presetId: "codex", action: "install", status: "expired", error: "gone" }];
    },
  });
  return {
    calls,
    post: (body) => postJson(app, "/api/machine-daemons/harness-actions", body),
    get: (id) => app.request(`/api/machine-daemons/harness-actions/${encodeURIComponent(id)}`, {}, {}),
    list: (query) => app.request(`/api/machine-daemons/harness-actions${query}`, {}, {}),
  };
}

test("harness sign-in request routes: signed-out cards, idempotency, remote vs local sign-in, and refusals", async () => {
  const agentUser = { id: "agent-run:run", email: "owner@example.test", agentRun: RUN };
  const agent = signInRoute(agentUser);
  const res = await agent.post({ harness: "agy", reason: "Daily report runs on Antigravity", requestId: "r1" });
  assert.equal(res.status, 200);
  assert.equal(res.headers.get("cache-control"), "private, no-store");
  assert.deepEqual(await res.json(), {
    messageId: agent.appended[0].append.messageId, harness: "antigravity", program: "Google Antigravity",
    machineId: "machine:a", machineName: "srv", login: "signed_out", signInHere: true,
  });
  const [{ channelId, append }] = agent.appended;
  assert.equal(channelId, "channel");
  assert.match(append.messageId, /^harness-sign-in-request:[a-f0-9]{64}$/u);
  assert.equal(append.messageKind, "xmatrix.system.harness-sign-in-request");
  assert.deepEqual(append.waitsOnUserIds, ["owner"]);
  assert.equal(append.body, "**claude** asks to sign in Google Antigravity on srv: Daily report runs on Antigravity\n\nThe machine's owner signs it in on this card.");
  assert.deepEqual(harnessSignedOutNoticeOf(append.residual.appMetadata), {
    requestedBy: "claude",
    signedOut: { harness: "antigravity", program: "Google Antigravity", machineId: "machine:a", machineName: "srv" },
  });
  await agent.post({ harness: "agy", reason: "Daily report runs on Antigravity", requestId: "r1" });
  await agent.post({ harness: "agy", reason: "Daily report runs on Antigravity", requestId: "r2" });
  const ids = agent.appended.map((item) => item.append.messageId);
  assert.equal(ids[1], ids[0]);
  assert.notEqual(ids[2], ids[0]);

  const other = {
    ...BASE_DAEMON, id: "daemon:b", machineId: "machine:b", machineName: "laptop", status: "offline",
    metadata: inventory([{ id: "pi", installed: true, probeStatus: "ok", version: "0.9.0" }]),
  };
  const multi = signInRoute(agentUser, [BASE_DAEMON, other]);
  const piBody = await (await multi.post({ harness: "pi", machineId: "machine:b" })).json();
  assert.deepEqual([piBody.signInHere, piBody.machineName], [false, "laptop"]);
  assert.match(multi.appended[0].append.body, /^\*\*claude\*\* asks to sign in Pi on laptop\.\n/u);

  const sequenced = await signInRoute(agentUser, [BASE_DAEMON], async () => 42).post({ harness: "agy" });
  const seqBody = await sequenced.json();
  assert.equal(seqBody.sequence, 42);
  assert.match(seqBody.messageId, /^harness-sign-in-request:/u);

  // Refusals: people 403, malformed/custom/zcode/unknown 400, foreign machine 404, missing install 409.
  const person = signInRoute({ id: "owner", email: "owner@example.test" });
  assert.equal((await person.post({ harness: "codex" })).status, 403);
  const badAgent = signInRoute(agentUser);
  for (const body of [
    {}, { harness: "" }, { harness: "codex", reason: 7 }, { harness: "codex", machineId: 3 },
    { harness: "codex", requestId: "../x" }, { harness: "custom" }, { harness: "no-such-harness" },
  ]) {
    assert.equal((await badAgent.post(body)).status, 400);
  }
  const zcode = await badAgent.post({ harness: "zcode" });
  assert.equal(zcode.status, 400);
  assert.match((await zcode.json()).error, /explicitly refuses ZCode/u);
  assert.equal((await badAgent.post({ harness: "codex", machineId: "machine:elsewhere" })).status, 404);
  const missing = signInRoute(agentUser, [{ ...BASE_DAEMON, metadata: inventory([{ id: "antigravity", installed: false, probeStatus: "missing" }]) }]);
  const refused = await missing.post({ harness: "antigravity" });
  assert.equal(refused.status, 409);
  assert.match((await refused.json()).error, /not installed on srv\. Install it there first: xmatrix harness install antigravity/u);
  assert.deepEqual([...person.appended, ...badAgent.appended, ...missing.appended], []);
});

test("harness action routes, DB status/recent reads, expiry settlement, and login_finish code validation", async () => {
  const owner = actionRoute({ id: "owner" });
  const res = await owner.post({ machineId: "machine:a", presetId: "claude", action: "update", command: "rm -rf /" });
  assert.equal(res.status, 202);
  assert.equal(res.headers.get("cache-control"), "private, no-store");
  const body = await res.json();
  assert.match(body.controlId, /^harness:[0-9a-f-]{36}$/u);
  assert.deepEqual({ ...body, controlId: "x" }, { controlId: "x", presetId: "claude", action: "update", status: "queued" });
  const issued = owner.calls.find((c) => c.name === "issue").input;
  assert.deepEqual(issued.payload, { type: "machine_harness_action", requestId: body.controlId, presetId: "claude", action: "update" });
  assert.deepEqual([issued.ownerUserId, issued.machineId, issued.hostId, issued.daemonId, issued.action, issued.commandType],
    ["owner", "machine:a", "host-a", "daemon:a", "issue", "harness_action"]);
  assert.deepEqual(issued.principal, { kind: "user", id: "owner" });

  // Agent Run: refused for update/quota_reset/foreign refresh, allowed for own machine refresh & owner-scoped status reads.
  const agent = actionRoute({ id: "agent-run:run", agentRun: { runId: "run", ownerUserId: "owner", machineId: "machine:a" } });
  for (const b of [
    { machineId: "machine:a", presetId: "claude", action: "update" },
    { machineId: "machine:a", presetId: "codex", action: "quota_reset" },
    { machineId: "machine:b", presetId: "custom", action: "refresh" },
  ]) {
    assert.equal((await agent.post(b)).status, 403);
  }
  assert.deepEqual(agent.calls, []);
  await agent.get(CONTROL_ID);
  assert.deepEqual(agent.calls.map((c) => c.input.ownerUserId), ["owner"]);
  assert.equal((await agent.post({ machineId: "machine:a", presetId: "custom", action: "refresh" })).status, 202);
  const refreshIssued = agent.calls.find((c) => c.name === "issue").input;
  assert.deepEqual([refreshIssued.ownerUserId, refreshIssued.machineId, refreshIssued.payload.action], ["owner", "machine:a", "refresh"]);
  assert.deepEqual(refreshIssued.principal, { kind: "user", id: "owner" });

  // Input validation, ZCode refusal, offline/ambiguous multi-host 409, ControlError forwarding, status reads.
  const badOwner = actionRoute({ id: "owner" });
  for (const b of [
    { machineId: "machine:a", presetId: "claude", action: "purge" },
    { machineId: "machine:a", presetId: "../x", action: "update" },
    { presetId: "claude", action: "update" },
    { machineId: "machine:a", hostId: 3, presetId: "claude", action: "update" },
    { machineId: "machine:a", presetId: "zcode", action: "install" },
  ]) {
    assert.equal((await badOwner.post(b)).status, 400);
  }
  const zcodeAction = await badOwner.post({ machineId: "machine:a", presetId: "zcode", action: "login_start" });
  assert.equal(zcodeAction.status, 400);
  assert.match((await zcodeAction.json()).error, /explicitly refuses ZCode/u);
  const offline = actionRoute({ id: "owner" }, { daemons: [{ ...BASE_DAEMON, status: "offline" }] });
  assert.equal((await offline.post({ machineId: "machine:a", presetId: "claude", action: "install" })).status, 409);
  const twoHosts = actionRoute({ id: "owner" }, { daemons: [BASE_DAEMON, { ...BASE_DAEMON, id: "daemon:b", hostId: "host-b" }] });
  assert.equal((await twoHosts.post({ machineId: "machine:a", presetId: "claude", action: "install" })).status, 409);
  assert.equal((await twoHosts.post({ machineId: "machine:a", hostId: "host-b", presetId: "claude", action: "install" })).status, 409);
  for (const c of [badOwner, offline, twoHosts]) assert.equal(c.calls.some((x) => x.name === "issue"), false);

  const refused = actionRoute({ id: "owner" }, { refusal: new ControlError("harness_action_unavailable", 409, "unavailable") });
  const refusalRes = await refused.post({ machineId: "machine:a", presetId: "claude", action: "update" });
  assert.equal(refusalRes.status, 409);
  assert.equal((await refusalRes.json()).code, "harness_action_unavailable");

  const readRes = await owner.get(CONTROL_ID);
  assert.equal(readRes.status, 200);
  assert.equal((await readRes.json()).status, "running");
  assert.deepEqual(owner.calls.at(-1), { name: "status", input: { ownerUserId: "owner", controlId: CONTROL_ID } });
  assert.equal((await owner.get("quota:1")).status, 404);
  assert.equal((await actionRoute({ id: "owner" }, { status: { controlId: CONTROL_ID, status: "missing" } }).get(CONTROL_ID)).status, 404);

  // Recent actions list route & SQL scoping.
  const listRes = await owner.list("?machineId=machine%3Aa");
  assert.equal(listRes.status, 200);
  assert.equal(listRes.headers.get("cache-control"), "private, no-store");
  assert.equal((await listRes.json()).actions[0].status, "expired");
  assert.equal((await owner.list("")).status, 400);
  const listAgent = actionRoute({ id: "agent-run:run", agentRun: { runId: "run", ownerUserId: "owner" } });
  assert.equal((await listAgent.list("?machineId=machine%3Aa")).status, 403);
  assert.deepEqual(listAgent.calls, []);

  // login_finish code trimming & refusal on non-login_finish or bad codes.
  const loginOwner = actionRoute({ id: "owner" });
  assert.equal((await loginOwner.post({ machineId: "machine:a", presetId: "claude", action: "login_finish", code: "  pasted#code  " })).status, 202);
  assert.deepEqual({ ...loginOwner.calls.find((c) => c.name === "issue").input.payload, requestId: "x" },
    { type: "machine_harness_action", requestId: "x", presetId: "claude", action: "login_finish", code: "pasted#code" });
  for (const b of [
    { action: "login_start", code: "abc" }, { action: "logout", code: "abc" }, { action: "update", code: "abc" },
    { action: "login_finish", code: "a\nb" }, { action: "login_finish", code: "" }, { action: "login_finish", code: 7 },
  ]) {
    assert.equal((await loginOwner.post({ machineId: "machine:a", presetId: "claude", ...b })).status, 400);
  }
  assert.equal(loginOwner.calls.filter((c) => c.name === "issue").length, 1);

  // DB readHarnessActionStatus & readRecentHarnessActions.
  const queries = [];
  const makeDb = (handler) => ({
    cacheMode: "disabled",
    transaction: async (_ctx, cb) => cb({ query: async (q) => { queries.push(q); return handler(q); } }),
  });
  const baseRow = (row) => [{
    command_id: CONTROL_ID,
    payload_json: { type: "machine_harness_action", requestId: CONTROL_ID, presetId: "codex", action: "install" },
    result_json: null, completed_at: null, expired: false, abandoned: false,
    created_at: new Date("2026-10-07T10:09:00Z"), ...row,
  }];
  const queued = await readHarnessActionStatus(
    makeDb((q) => q.name === "machine_harness_action_status_v2"
      ? baseRow({ status: "pending", payload_json: { type: "machine_harness_action", requestId: CONTROL_ID, presetId: "goose", action: "install" } })
      : []),
    { requestId: "read", ownerUserId: "owner", controlId: CONTROL_ID },
  );
  assert.deepEqual(queued, { controlId: CONTROL_ID, presetId: "goose", action: "install", status: "queued", requestedAt: "2026-10-07T10:09:00.000Z" });
  assert.deepEqual(queries[0].values, [CONTROL_ID, "owner", HARNESS_ACTION_SETTLE_MS]);

  const readRow = (row) => readHarnessActionStatus(makeDb(() => baseRow(row)), { requestId: "read", ownerUserId: "owner", controlId: CONTROL_ID });
  assert.equal((await readRow({ status: "leased" })).status, "running");
  const abandoned = await readRow({ status: "leased", abandoned: true });
  assert.equal(abandoned.status, "expired");
  assert.match(abandoned.error, /stopped responding before it reported a result/u);
  const unclaimed = await readRow({ status: "pending", expired: true });
  assert.equal(unclaimed.status, "expired");
  assert.match(unclaimed.error, /did not pick up the action/u);
  const late = await readRow({
    status: "completed", abandoned: true,
    result_json: { result: { presetId: "codex", action: "install", status: "succeeded", item: { id: "codex", installed: false, probeStatus: "missing" } } },
  });
  assert.equal(late.status, "succeeded");
  assert.equal(HARNESS_ACTION_SETTLE_MS > HARNESS_ACTION_CLAIM_TTL_MS + HARNESS_ACTION_TIMEOUT_MS, true);

  queries.length = 0;
  assert.deepEqual(await readRecentHarnessActions(makeDb(() => []), { requestId: "r", ownerUserId: "owner", machineId: "machine:a" }), []);
  assert.deepEqual(queries[0].values.slice(0, 2), ["owner", "machine:a"]);
  assert.equal(queries[0].values[2].includes("release"), false);
  assert.equal(queries[0].values[2].some((a) => a.startsWith("login") || a === "logout"), false);
  assert.match(queries[0].text, /DISTINCT ON \(payload_json->>'presetId'\)/u);
});

test("harness question withdrawal, answer boundary enforcement, and harness registry delivery", async () => {
  const session = channelInstanceSession();
  const withdrawal = { type: "harness_question_closed", requestId: "report-1", channelId: "channel", cardRequestId: "card-1" };
  const { port, commands } = recordingAgentInstancePort({ settleQuestionnaire: async () => ({ state: { state: "cancelled" }, changed: true }) });
  const receipt = await port.execute(session, withdrawal);
  assert.deepEqual([receipt.type, receipt.requestId], ["pong", "report-1"]);
  assert.deepEqual(commands.map((c) => c.family), ["settle-questionnaire"]);
  assert.deepEqual(commands[0].input, {
    channelId: "channel", messageId: "message:card-1", settlement: { state: "cancelled" }, askedByInstanceId: "instance-1",
  });
  await assert.rejects(port.execute(session, { ...withdrawal, cardRequestId: "bad id" }));

  const pushed = [];
  const first = await settleQuestionnaireInPlace(
    {}, { channelId: "channel", messageId: "message:card-1", settlement: { state: "cancelled", reason: "interrupted" } },
    { settle: async (_env, input) => ({ state: input.settlement, changed: true }), publish: async (_env, p) => { pushed.push(p); } },
  );
  assert.deepEqual(first, { state: { state: "cancelled", reason: "interrupted" }, changed: true });
  await settleQuestionnaireInPlace(
    {}, { channelId: "channel", messageId: "message:card-1", settlement: { state: "cancelled" } },
    { settle: async () => ({ state: { state: "answered" }, changed: false }), publish: async (_env, p) => { pushed.push(p); } },
  );
  assert.deepEqual(pushed, [{ channelId: "channel", messageId: "message:card-1", state: { state: "cancelled", reason: "interrupted" } }]);

  assert.deepEqual(questionnaireAnswerTarget({ kind: "xmatrix.questionnaire_answer.v1", questionnaireMessageId: " card ", answers: { branch: ["main", 3] } }),
    { cardMessageId: "card", answers: { branch: ["main"] } });
  assert.equal(questionnaireAnswerTarget({ kind: "other", questionnaireMessageId: "card" }), undefined);
  assert.equal(settledQuestionnaireRefusal({ state: "cancelled" }).code, "questionnaire_withdrawn");
  assert.match(settledQuestionnaireRefusal({ state: "cancelled" }).error, /Add your response to the document/u);
  assert.equal(settledQuestionnaireRefusal({ state: "answered" }).code, "questionnaire_answered");

  await assert.rejects(postgresMessageAppend({}, "channel", {
    commandId: "internal-append", messageId: "answer", channelId: "channel", body: "allow",
    principal: { kind: "user", id: "owner" },
    residual: { appMetadata: { kind: "xmatrix.questionnaire_answer.v1", questionnaireMessageId: "card-1" } },
  }), { code: "invalid_command", message: "Answer the questionnaire on its card" });

  const hubAnn = { namespace: QUESTIONNAIRE_STATE_ANNOTATION_NAMESPACE, authorUserId: "system:xmatrix", payload: { state: "cancelled" } };
  assert.deepEqual(questionnaireStateOf([hubAnn]), { state: "cancelled" });
  assert.deepEqual(questionnaireStateOf([{ ...hubAnn, payload: { state: "cancelled", reason: "interrupted" } }]),
    { state: "cancelled", reason: "interrupted" });
  assert.equal(questionnaireStateOf([{ ...hubAnn, authorUserId: "user:mallory" }]), undefined);
  assert.equal(questionnaireStateOf([{ ...hubAnn, payload: { state: "open" } }]), undefined);
  assert.deepEqual(questionnaireStateOf([{ ...hubAnn, payload: { state: "answered", answers: { q: ["a", 1] } } }]),
    { state: "answered", answers: { q: ["a"] } });

  // Harness registry delivery on daemon connect.
  const caps = ["hub_harness_registry_v1"];
  const sent = harnessRegistryForConnect({ capabilities: caps });
  assert.deepEqual(JSON.parse(sent.harnessRegistry), AGENT_PRESETS);
  assert.deepEqual(harnessRegistryForConnect({ capabilities: caps, harnessRegistrySha256: sha256HexSync(sent.harnessRegistry) }), {});
  assert.deepEqual(harnessRegistryForConnect({ capabilities: caps, harnessRegistrySha256: "0".repeat(64) }), sent);
  assert.deepEqual(harnessRegistryForConnect({ capabilities: [] }), {});
  assert.deepEqual(harnessRegistryForConnect({}), {});
});

test("harness release watch: registry endpoints, co-versioned npm binaries, target dispatch, cell routing, and observability", async () => {
  const recipe = { unix: { command: "x", args: ["update"] }, windows: null };
  const npm = { id: "claude", management: { update: recipe, latest: { kind: "npm", package: "@anthropic-ai/claude-code" } } };
  const pypi = { id: "vibe", management: { update: recipe, latest: { kind: "pypi", package: "mistral-vibe" } } };
  const unpublished = { id: "cursor", management: { update: recipe } };
  const unupdatable = { id: "amp", management: { update: { unix: null, windows: null } } };
  const target = (presetId, owner = "owner") => ({
    presetId, ownerUserId: owner, ownerEmail: `${owner}@example.test`, machineId: "machine", hostId: "host", daemonId: `daemon-${owner}`,
  });

  assert.equal(latestVersionUrl(npm.management.latest), "https://registry.npmjs.org/@anthropic-ai%2fclaude-code/latest");
  assert.equal(latestVersionUrl(pypi.management.latest), "https://pypi.org/pypi/mistral-vibe/json");
  assert.equal(latestVersionUrl({ kind: "npm", package: "../evil" }), undefined);
  assert.equal(latestVersionUrl({ kind: "npm", package: "Bad Name" }), undefined);
  assert.equal(latestVersionFromBody("npm", { version: "2.1.289" }), "2.1.289");
  assert.equal(latestVersionFromBody("pypi", { info: { version: "2.25.8" } }), "2.25.8");
  for (const [kind, payload] of [["npm", { version: "1.0.0\n" }], ["npm", { version: 3 }], ["pypi", { version: "1.0.0" }]]) {
    assert.equal(latestVersionFromBody(kind, payload), undefined);
  }

  const sizeFetcher = (size) => async () => new Response(JSON.stringify({ readme: "x".repeat(size), version: "1.2.3" }));
  assert.equal(await fetchLatestVersion(npm.management.latest, sizeFetcher(200 * 1024)), "1.2.3");
  assert.equal(await fetchLatestVersion(npm.management.latest, sizeFetcher(2 * 1024 * 1024)), undefined);
  assert.equal(await fetchLatestVersion(npm.management.latest, async () => new Response("", { status: 503 })), undefined);
  assert.equal(await fetchLatestVersion(npm.management.latest, async () => { throw new Error("offline"); }), undefined);

  // Co-versioned optionalDependencies HEAD gating.
  const codex = { kind: "npm", package: "@openai/codex" };
  const manifest = JSON.stringify({
    name: "@openai/codex", version: "0.173.0",
    optionalDependencies: {
      "@openai/codex-linux-x64": "npm:@openai/codex@0.173.0-linux-x64",
      "@openai/codex-darwin-arm64": "npm:@openai/codex@0.173.0-darwin-arm64",
      "@esbuild/linux-x64": "0.28.2",
    },
  });
  const checked = [];
  let linuxPublished = false;
  const codexFetcher = async (url, init) => {
    if (init?.method === "HEAD") {
      checked.push(url);
      if (url.endsWith("/0.173.0-linux-x64")) return new Response("", { status: linuxPublished ? 200 : 404 });
      if (url.endsWith("/0.173.0-darwin-arm64")) return new Response("", { status: 200 });
      return new Response("", { status: 404 });
    }
    return new Response(manifest, { status: 200 });
  };
  assert.equal(await fetchLatestVersion(codex, codexFetcher), undefined);
  assert.deepEqual(checked.sort(), [
    "https://registry.npmjs.org/@openai%2fcodex/0.173.0-darwin-arm64",
    "https://registry.npmjs.org/@openai%2fcodex/0.173.0-linux-x64",
  ]);
  linuxPublished = true;
  assert.equal(await fetchLatestVersion(codex, codexFetcher), "0.173.0");

  // watchHarnessReleases passes.
  const watchAll = async (latest, found) => {
    const asked = [];
    const commands = [];
    const result = await watchHarnessReleases({}, {
      presets: [npm, pypi, unpublished, unupdatable],
      latest,
      targets: async (releases) => { asked.push(releases); return found(releases); },
      issue: async (command) => { commands.push(command); return { command: { id: command.controlId } }; },
    });
    return { result, asked, commands };
  };
  const partial = await watchAll(async (l) => (l.kind === "npm" ? "2.1.289" : undefined), () => [target("claude")]);
  assert.deepEqual(partial.result, { issued: 1 });
  assert.deepEqual(partial.asked, [[{ presetId: "claude", version: "2.1.289" }, { presetId: "cursor" }]]);
  assert.deepEqual(Object.keys(partial.commands[0].payload).sort(), ["action", "presetId", "requestId", "type"]);
  assert.deepEqual([partial.commands[0].commandType, partial.commands[0].principal.id, partial.commands[0].payload.action, partial.commands[0].payload.presetId],
    ["harness_action", "owner", "release", "claude"]);
  assert.equal(partial.commands[0].controlId, partial.commands[0].payload.requestId);

  let issueAttempts = 0;
  assert.deepEqual(await watchHarnessReleases({}, {
    presets: [npm], latest: async () => "2.1.289", targets: async () => ["a", "b"].map((o) => target("claude", o)),
    issue: async () => { if (++issueAttempts === 1) throw new Error("authority unavailable"); return {}; },
  }), { issued: 1 });

  const full = await watchAll(async (l) => (l.kind === "npm" ? "2.1.289" : "2.25.8"), (rels) => rels.map(({ presetId }) => target(presetId)));
  assert.deepEqual(full.result, { issued: 3 });
  assert.deepEqual(full.commands.map((c) => c.payload.presetId), ["claude", "vibe", "cursor"]);

  let targetsRead = false;
  assert.deepEqual(await watchHarnessReleases({}, {
    presets: [npm, pypi], latest: async () => undefined, targets: async () => { targetsRead = true; return []; },
  }), { issued: 0 });
  assert.equal(targetsRead, false);

  // Runtime cell routing beside PostgreSQL, retryable outages vs defects, version rollout 404s, and RelayRuntimeLive routes.
  const runtimeNs = (answer) => {
    const calls = [];
    return {
      calls,
      idFromName: (name) => ({ name }),
      get: (id, options) => ({
        fetch: async (request) => {
          calls.push({ name: id.name, locationHint: options?.locationHint, method: request.method, path: new URL(request.url).pathname });
          return answer(request);
        },
      }),
    };
  };
  const apacNs = runtimeNs(() => Response.json({ issued: 3 }));
  assert.deepEqual(await watchHarnessReleasesBesidePostgres({ RELAY_RUNTIME: apacNs, XMATRIX_RUNTIME_LOCATION_HINT: "apac" }), { issued: 3 });
  assert.deepEqual(apacNs.calls, [{ name: "cell-0@apac", locationHint: "apac", method: "POST", path: RELAY_RUNTIME_HARNESS_RELEASE_WATCH_PATH }]);

  const outage = Object.assign(new Error("Connection terminated unexpectedly"), { code: "ECONNRESET" });
  const answered503 = await answerHarnessReleaseWatch({}, async () => { throw outage; });
  assert.equal(answered503.status, 503);
  const body503 = await answered503.json();
  assert.equal(body503.retryable, true);
  assert.deepEqual(await watchHarnessReleasesBesidePostgres({ RELAY_RUNTIME: runtimeNs(() => Response.json(body503, { status: 503 })) }), { issued: 0 });

  const defect = new TypeError("target.presetId is undefined");
  await assert.rejects(answerHarnessReleaseWatch({}, async () => { throw defect; }), (err) => err === defect);
  await assert.rejects(
    watchHarnessReleasesBesidePostgres({ RELAY_RUNTIME: runtimeNs(() => Response.json({ error: "Not found" }, { status: 404 })) }),
    (err) => /answered 404: Not found/u.test(err.cause?.message),
  );

  const deployed = { CF_VERSION_METADATA: { id: "new-version" } };
  assert.deepEqual(await watchHarnessReleasesBesidePostgres({
    ...deployed, RELAY_RUNTIME: runtimeNs(() => Response.json({ error: "Not found", workerVersion: "old-version" }, { status: 404 })),
  }), { issued: 0 });
  await assert.rejects(watchHarnessReleasesBesidePostgres({
    ...deployed, RELAY_RUNTIME: runtimeNs(() => Response.json({ error: "Not found", workerVersion: "new-version" }, { status: 404 })),
  }), (err) => /answered 404: Not found/u.test(err.cause?.message));

  const { RelayRuntimeLive } = await import("../src/relay-runtime.ts");
  const cell = Object.assign(Object.create(RelayRuntimeLive.prototype), { env: { CF_VERSION_METADATA: { id: "cell-version" } }, ctx: { waitUntil() {} } });
  const notFoundRes = await cell.fetch(new Request("https://relay-runtime/internal/no-such-route", { method: "POST" }));
  assert.equal(notFoundRes.status, 404);
  assert.deepEqual(await notFoundRes.json(), { error: "Not found", workerVersion: "cell-version" });
  const unboundCell = Object.assign(Object.create(RelayRuntimeLive.prototype), { env: {}, ctx: { waitUntil() {} } });
  await assert.rejects(
    unboundCell.fetch(new Request(`https://relay-runtime${RELAY_RUNTIME_HARNESS_RELEASE_WATCH_PATH}`, { method: "POST" })),
    /PostgreSQL Machine bindings are unavailable/u,
  );

  // Observability telemetry: lost response recovery, PII exclusion, receiver outage stages, broken telemetry preserves defects.
  const observedEnv = (points) => ({
    RELAY_AUTHORITY_OBSERVABILITY_ENABLED: "true", CF_VERSION_METADATA: { id: "test-version" },
    RELAY_AUTHORITY_OBSERVABILITY_AE: { writeDataPoint: (p) => points.push(p) },
  });
  const pts = [];
  const env1 = observedEnv(pts);
  let issuedCount = 0;
  let readCount = 0;
  let loseResponse = true;
  const reset = Object.assign(new Error("storage reset"), { retryable: true });
  const flakyNs = runtimeNs(async () => {
    const response = await answerHarnessReleaseWatch(env1, (cellEnv) => watchHarnessReleases(cellEnv, {
      presets: [npm], latest: async () => "2.1.289",
      targets: async () => { readCount++; return issuedCount ? [] : [target("claude", "private-owner")]; },
      issue: async () => { issuedCount++; },
    }));
    if (loseResponse) { loseResponse = false; throw reset; }
    return response;
  });
  await assert.rejects(watchHarnessReleasesBesidePostgres({ ...env1, RELAY_RUNTIME: flakyNs }), (err) => err.cause === reset);
  assert.equal(flakyNs.calls.length, 1);
  assert.deepEqual(await watchHarnessReleasesBesidePostgres({ ...env1, RELAY_RUNTIME: flakyNs }), { issued: 0 });
  assert.deepEqual([readCount, issuedCount], [2, 1]);
  assert.deepEqual(pts.filter((p) => ["completed", "failed"].includes(p.blobs[1])).map((p) => [p.blobs[0], p.blobs[1], p.doubles[1]]), [
    ["runtime", "completed", 1], ["cron", "failed", 0], ["runtime", "completed", 0], ["cron", "completed", 0],
  ]);
  assert.ok(pts.some((p) => p.blobs[1] === "target_read"));
  assert.ok(pts.every((p) => p.indexes[0] === "harness_release_watch_v1" && p.blobs[2] === "test-version" && Number.isFinite(p.doubles[0]) && p.doubles[0] >= 0));
  assert.doesNotMatch(JSON.stringify(pts), /private-owner|2\.1\.289|storage reset/);

  const pts2 = [];
  const env2 = observedEnv(pts2);
  assert.equal((await answerHarnessReleaseWatch(env2, (cellEnv) => watchHarnessReleases(cellEnv, {
    presets: [npm], latest: async () => "2.1.289", targets: async () => { throw outage; },
  }))).status, 503);
  assert.deepEqual(pts2.map((p) => p.blobs.slice(0, 2)), [
    ["runtime", "started"], ["runtime", "registry_read"], ["runtime", "target_read"], ["runtime", "close"], ["runtime", "deferred"],
  ]);
  const origDefect = new TypeError("original failure");
  env2.RELAY_AUTHORITY_OBSERVABILITY_AE.writeDataPoint = () => { throw new Error("telemetry unavailable"); };
  await assert.rejects(answerHarnessReleaseWatch(env2, async () => { throw origDefect; }), (err) => err === origDefect);
});
