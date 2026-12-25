import assert from "node:assert/strict";
import test from "node:test";
import { DurableObject } from "cloudflare:workers";
import * as decoding from "lib0/decoding";
import { Pool } from "pg";
import {
  ControlError,
  PageControlError as __db_PageControlError,
  PostgresPageRepository as __db_PostgresPageRepository,
} from "@xmatrix/db";
const db = {
  ControlError,
  PageControlError: __db_PageControlError,
  PostgresPageRepository: __db_PostgresPageRepository,
};
import { PageControlError, PostgresPageRepository } from "@xmatrix/db";
import { PAGE_MESSAGE_CO_WRITE } from "@xmatrix/protocol";
import { sendErrorReports } from "@xmatrix/protocol/error-reporting";
import { pageDatabaseOptions } from "../src/index-routes-pages.ts";
import { PageAssistantOutputReceiver, parsePageAssistantOutput } from "../src/page-assistant-output.ts";
import { isPageBlocksEnabled, isPageSessionBlockShardsEnabled, shouldMirrorPageRevisions } from "../src/page-blocks-flag.ts";
import { pageCoWriteDataPoint } from "../src/page-co-write-diagnostics.ts";
import { PageSession } from "../src/page-session.ts";
import { RelayPageSession } from "../src/page-session-do.ts";
import * as doChunkedStorage from "../src/do-chunked-storage.ts";
import { POSTGRES_MESSAGE_CONNECT_TIMEOUT_MS } from "../src/postgres-message-database-policy.ts";
import { authorityFailure } from "../src/run-principal.ts";
import * as serverErrorDiagnostic from "../src/server-error-diagnostic.ts";
import { agentRunAllowed as allowed } from "./support/agent-run-routes.mjs";
import { capturingConsole } from "./support/capturing-console.mjs";
import { compileCommonJsSourceModule } from "./support/commonjs-source-module.mjs";
import { captureErrorReports, createDiagnosticDatabase, exceptionEvents } from "./support/error-reports.mjs";

const pageSessionModule = await compileCommonJsSourceModule(new URL("../src/page-session-do.ts", import.meta.url));
const PAGE_ID = "12345678-1234-1234-1234-123456789abc";
const WRITER = { kind: "agent", id: "writer", label: "Writer", ownerUserId: "owner", conversationId: "channel", runProof: { runId: "run", instanceId: "instance", executionKey: "generation" } };
const HEAD = { body: "# Page\n\nAnchor\n", revision: 1, agentSuggestOnly: false };

function loadMockedRelayPageSession(overrides = {}) {
  const modules = {
    "cloudflare:workers": { DurableObject },
    "@xmatrix/db": db,
    "@xmatrix/protocol": {},
    "./server-error-diagnostic": serverErrorDiagnostic,
    "./postgres-authority-http": { postgresControlErrorResponse: () => new Response("", { status: 400 }) },
    "./error-contract": { failureResponse: () => new Response("", { status: 503 }), transientFailure: () => null },
    "./postgres-authority-fleet": { createPostgresAuthorityDatabase: () => ({}) },
    "./postgres-message-database-policy": { POSTGRES_MESSAGE_CONNECT_TIMEOUT_MS: 5_000 },
    "./page-session": {},
    "./page-summary": { async startPageSummary() { return { started: false }; } },
    "./page-blocks-flag": { isPageSessionBlockShardsEnabled: () => false, pageRepositoryOptions: () => ({}) },
    "./page-block-shards": { BLOCK_SHARD_STORAGE_PREFIX: "block:" },
    "./relay-v2-primitives": {},
    "./page-co-write-diagnostics": {},
    "./page-co-write-instruction": { async tellPageCoWriter() {} },
    "./runtime-transport/runtime-principal-delivery": {},
    "./page-output-receipts": {},
    "./block-placement-fanout": {},
    "./page-change-delivery": {},
    "./norn-facts": { async syncPageFacts() {} },
    "./norn-page-programs": { pageProgramsKey: () => "k", async syncPagePrograms() { return []; }, async loadSpaceLibraryCatalog() { return []; }, async runningPageNornPrograms() { return []; } },
    "./agent-launch-coordinator-wake": { async wakeAgentLaunchCoordinator() {} },
    "./channel-block-do-host": { ChannelBlockDoHost: class {}, isChannelBlockSocket: () => false },
    "./channel-document-do-host": { ChannelDocumentDoHost: class {}, isChannelDocumentSocket: () => false },
    "./do-chunked-storage": doChunkedStorage,
    "./page-session-id": { pageSessionId: () => "page-session" },
    "./workspace-resource-notification": { async notifyWorkspaceResource() {} },
    ...overrides,
  };
  return pageSessionModule((name) => {
    if (Object.hasOwn(modules, name)) return modules[name];
    throw new Error(`Unexpected import: ${name}`);
  }).RelayPageSession;
}

function makeRelayPageObject(Ctor, fields = {}) {
  const stored = new Map();
  let alarm = null;
  const obj = Object.create(Ctor.prototype);
  Object.assign(obj, {
    spaceId: "space-1", pageId: "page-1", env: {},
    ctx: {
      getWebSockets: () => [],
      waitUntil: () => {},
      storage: {
        get: async (k) => stored.get(k), put: async (k, v) => stored.set(k, v), delete: async (k) => stored.delete(k),
        getAlarm: async () => alarm, setAlarm: async (at) => { alarm = at; }, deleteAlarm: async () => { alarm = null; },
      },
    },
    ...fields,
  });
  return { obj, stored, get alarm() { return alarm; }, set alarm(v) { alarm = v; } };
}

test("Agent Run page & migration routes, page-blocks flags, and co-write diagnostics", async () => {
  const routeTable = [
    ["GET", "/api/spaces/space-1/pages", true], ["POST", "/api/spaces/space-1/pages", true],
    ["GET", "/api/spaces/space-1/pages/page-1", true], ["PUT", "/api/spaces/space-1/pages/page-1", true],
    ["PATCH", "/api/spaces/space-1/pages/page-1", true], ["DELETE", "/api/spaces/space-1/pages/page-1", true],
    ["GET", "/api/spaces/space-1/pages/page-1/history", true], ["GET", "/api/spaces/space-1/pages/page-1/recent-changes", true],
    ["GET", "/api/spaces/space-1/pages/page-1/awareness", true], ["GET", "/api/spaces/space-1/pages/page-1/programs", true],
    ["POST", "/api/spaces/space-1/pages/page-1/programs", false], ["GET", "/api/spaces/space-1/pages/page-1/changes", true],
    ["GET", `/api/spaces/space-1/pages/page-1/media/${"a".repeat(64)}.png`, true],
    ["GET", "/api/spaces/space-1/page-links", true], ["POST", "/api/spaces/space-1/page-links", true],
    ["DELETE", "/api/spaces/space-1/page-links?pageId=page-1&conversationId=channel-1", true],
    ["DELETE", "/api/spaces/space-1/page-links/link-1", false],
    ["PUT", "/api/spaces/space-1/page-links/link-1/resolution", true],
    ["GET", "/api/channels/channel-1/page-space", true], ["GET", "/api/channels/channel-1/pages", true],
    ["GET", "/api/spaces/space-1/pages/page-1/mounts/mount-1/content", false],
    ["POST", "/api/spaces/space-1/pages/page-1/revisions/3/promote", true],
    ["POST", "/api/spaces/space-1/pages/page-1/purge", true],
    ["GET", "/api/spaces/space-1/pages/page-1/read", false], ["PUT", "/api/spaces/space-1/pages/page-1/read", false],
    ["GET", "/api/spaces/space-1/page-migration", true], ["PUT", "/api/spaces/space-1/page-migration/draft", true],
    ["PATCH", "/api/spaces/space-1/page-migration/draft", false], ["POST", "/api/spaces/space-1/page-migration/apply", true],
    ["GET", "/api/spaces/space-1/page-migration/import/repositories", false], ["POST", "/api/spaces/space-1/page-migration/import", false],
  ];
  for (const [m, p, want] of routeTable) assert.equal(allowed(m, p), want, `${m} ${p}`);

  assert.deepEqual([
    isPageBlocksEnabled({}, "space-1"),
    isPageBlocksEnabled({ PAGE_BLOCKS_SPACE_IDS: "space-a, space-b" }, "space-a"),
    isPageBlocksEnabled({ PAGE_BLOCKS_SPACE_IDS: "space-a, space-b" }, "space-c"),
    isPageBlocksEnabled({ PAGE_BLOCKS_ENABLED: "true" }, "any"),
    isPageBlocksEnabled({ PAGE_BLOCKS_ENABLED: "false", PAGE_BLOCKS_SPACE_IDS: "space-a" }, "space-a"),
    shouldMirrorPageRevisions({}), shouldMirrorPageRevisions({ PAGE_BLOCKS_MIRROR_REVISIONS: "true" }),
    shouldMirrorPageRevisions({ PAGE_BLOCKS_MIRROR_REVISIONS: "false" }), shouldMirrorPageRevisions({ PAGE_BLOCKS_MIRROR_REVISIONS: " FALSE " }),
    isPageSessionBlockShardsEnabled({}, "space-a"),
    isPageSessionBlockShardsEnabled({ PAGE_SESSION_BLOCK_SHARDS_SPACE_IDS: "space-a" }, "space-a"),
    isPageSessionBlockShardsEnabled({ PAGE_BLOCKS_SPACE_IDS: "space-a, space-b", PAGE_SESSION_BLOCK_SHARDS_SPACE_IDS: "space-a" }, "space-a"),
    isPageSessionBlockShardsEnabled({ PAGE_BLOCKS_SPACE_IDS: "space-a, space-b", PAGE_SESSION_BLOCK_SHARDS_SPACE_IDS: "space-a" }, "space-b"),
    isPageSessionBlockShardsEnabled({ PAGE_BLOCKS_ENABLED: "false", PAGE_BLOCKS_SPACE_IDS: "space-a", PAGE_SESSION_BLOCK_SHARDS_ENABLED: "true" }, "space-a"),
    isPageSessionBlockShardsEnabled({ PAGE_BLOCKS_ENABLED: "true", PAGE_SESSION_BLOCK_SHARDS_ENABLED: "false", PAGE_SESSION_BLOCK_SHARDS_SPACE_IDS: "space-a" }, "space-a"),
  ], [false, true, false, true, false, true, true, false, false, false, false, true, false, false, false]);

  const point = await pageCoWriteDataPoint(
    { kind: "agent", id: "private-agent", label: "Private", ownerUserId: "private-owner", conversationId: "private-conv", runProof: { runId: "pr", instanceId: "pi", executionKey: "pe" } },
    "private-page",
    { event: "turn_end", outcome: "stalled", turn: 42, durationMs: 120000, editToTurnMs: 1500, firstDeltaMs: 0, firstTextMs: null, editToFirstTextMs: null, maxWriteGapMs: null, writes: 0 },
    "diagnostics-test-key",
  );
  assert.deepEqual(point.blobs.slice(0, 5), ["pages", "hub", "cowrite_turn_end", "stalled", "session_clock"]);
  assert.deepEqual(point.doubles, [1, 120000, 1500, 0, -1, -1, -1, 0]);
  assert.doesNotMatch(JSON.stringify(point), /private-|Private|diagnostics-test-key/u);
});

test("page DB timeouts, authorityFailure mapping, DO checkout budget, viewer recheck, and program sync retry", async (t) => {
  assert.deepEqual(
    [pageDatabaseOptions.connectTimeoutMs, pageDatabaseOptions.statementTimeoutMs, pageDatabaseOptions.transactionTimeoutMs, pageDatabaseOptions.lockTimeoutMs],
    [POSTGRES_MESSAGE_CONNECT_TIMEOUT_MS, 5_000, 10_000, 2_000],
  );
  const ctx = { json: (body, status) => Response.json(body, { status }) };
  const r403 = authorityFailure(ctx, new PageControlError("page_edit_forbidden", 403));
  assert.deepEqual([r403.status, (await r403.json()).code], [403, "page_edit_forbidden"]);
  const r503 = authorityFailure(ctx, new Error("Connection terminated due to connection timeout"));
  assert.deepEqual([r503.status, (await r503.json()).code], [503, "postgres_unavailable"]);

  for (const phase of ["load", "commit"]) {
    const checkouts = [];
    const m1 = t.mock.method(Pool.prototype, "connect", async function () { checkouts.push(this.options); throw new Error("test checkout intercepted"); });
    const m2 = phase === "commit" ? t.mock.method(PostgresPageRepository.prototype, "read", async () => ({ page: { headRevision: 1, body: "# Before\n", agentSuggestOnly: false } })) : null;
    const { obj } = makeRelayPageObject(RelayPageSession, {
      spaceId: null, pageId: null, rehydrated: null,
      env: { RELAY_POSTGRES_SHARD_ID: "test", RELAY_POSTGRES: { connectionString: "postgresql://localhost/unused" } },
    });
    obj.session = obj.newSession();
    try {
      const res = await obj.fetch(new Request("http://session/internal/edit", {
        method: "POST", headers: { "content-type": "application/json" },
        body: JSON.stringify({ spaceId: "space", pageId: "page", principal: { kind: "user", id: "author" }, baseRevision: 1, body: "# After\n", conversationIds: [] }),
      }));
      assert.equal(res.status, 500);
      assert.deepEqual([checkouts.length, checkouts[0].application_name, checkouts[0].connectionTimeoutMillis], [1, "xmatrix-page-session", POSTGRES_MESSAGE_CONNECT_TIMEOUT_MS]);
    } finally {
      obj.session.destroy();
      m1.mock.restore();
      m2?.mock.restore();
    }
  }

  // Viewer re-check without reading page body.
  const checked = [];
  t.mock.method(PostgresPageRepository.prototype, "access", async ({ principal }) => {
    checked.push(principal.id);
    if (principal.id === "revoked") throw new PageControlError("page_not_found", 404);
    return { canEdit: principal.id === "editor", agentSuggestOnly: false, headRevision: 3 };
  });
  t.mock.method(PostgresPageRepository.prototype, "read", async () => { throw new Error("must not read"); });
  const mkSock = (id, canEdit) => {
    const attachment = { connectionId: `c-${id}`, spaceId: "space", pageId: "page", canEdit, principal: { kind: "user", id, label: id } };
    return { closed: [], sent: [], attachment, deserializeAttachment: () => attachment, serializeAttachment(v) { this.attachment = v; }, send(f) { this.sent.push(f); }, close(code, reason) { this.closed.push({ code, reason }); } };
  };
  const sockets = [mkSock("editor", true), mkSock("revoked", false), mkSock("editor", true)];
  const recheck = makeRelayPageObject(RelayPageSession, {
    spaceId: "space", pageId: "page", rehydrated: Promise.resolve(),
    env: { RELAY_POSTGRES_SHARD_ID: "test", RELAY_POSTGRES: { connectionString: "postgresql://localhost/unused" } },
  });
  recheck.obj.ctx.getWebSockets = () => sockets;
  recheck.obj.session = recheck.obj.newSession();
  t.after(() => recheck.obj.session.destroy());
  await recheck.obj.alarm();
  assert.deepEqual([checked, sockets.map((s) => s.closed.map((c) => c.code))], [["editor", "revoked"], [[], [4003], []]]);

  // Program sync failure persists programsDue with backoff and preserves alarm on settle.
  t.mock.method(Pool.prototype, "connect", async () => { throw new Error("test checkout intercepted"); });
  t.mock.method(console, "error", () => undefined);
  const prog = makeRelayPageObject(RelayPageSession, {
    spaceId: "space", pageId: "page", rehydrated: Promise.resolve(), programsSynced: null, programsSyncing: Promise.resolve(), programsProblem: null,
    env: { RELAY_POSTGRES_SHARD_ID: "test", RELAY_POSTGRES: { connectionString: "postgresql://localhost/unused" } },
  });
  prog.obj.programsChanged({ kind: "agent", id: "agent", label: "claude", ownerUserId: "owner" }, "# Page\n\n```norn run check\nafter(1d)->wait\n```\n");
  await prog.obj.programsSyncing;
  assert.deepEqual(prog.stored.get("programsDue"), { userId: "owner", attempt: 0 });
  assert.ok(prog.alarm > Date.now() && prog.alarm <= Date.now() + 30_000);
  prog.alarm = null;
  await prog.obj.programsOwed();
  assert.deepEqual(prog.stored.get("programsDue"), { userId: "owner", attempt: 1 });
  assert.ok(prog.alarm > Date.now() + 30_000);
  prog.obj.session = { hasPendingEdits: false, commit: async () => null };
  await prog.obj.settle();
  assert.notEqual(prog.alarm, null);
});

test("RelayPageSession background tasks report structured diagnostics without blind console.error and skip answered 413", async (t) => {
  const dbError = Object.assign(new Error("Query read timeout"), { code: "QUERY_READ_TIMEOUT" });
  const diagDb = createDiagnosticDatabase({
    connectionString: "postgres://fixture", shardId: "shard-0",
    clientFactory: () => ({ connect: async () => {}, end: async () => {}, async query(i) { if (typeof i === "object") throw dbError; return { rows: [] }; } }),
  });
  let root;
  try { await diagDb.transaction({ requestId: "req-1", operation: "machine.command.issue" }, (tx) => tx.query({ name: "machine_control_issue_v1", text: "SELECT 1", maxRows: 1 })); }
  catch (e) { root = e; }

  const Ctor1 = loadMockedRelayPageSession({ "./page-summary": { async startPageSummary() { throw root; } } });
  const env1 = captureErrorReports(t);
  const log1 = await capturingConsole(async () => {
    await makeRelayPageObject(Ctor1, { summaryStarting: null }).obj.summaryDue();
    await sendErrorReports();
  });
  assert.deepEqual([log1.error.length, log1.warn.length, log1.warn[0][1].event], [0, 1, "page.summary.start"]);
  const rep1 = exceptionEvents(env1);
  assert.equal(rep1[0].exception.values[0].value, "Query read timeout");
  assert.ok(rep1[0].extra.database_failure_1?.includes("machine.command.issue"));

  const Ctor2 = loadMockedRelayPageSession({
    "./norn-facts": { async syncPageFacts() { throw new Error("facts boom"); } },
    "./norn-page-programs": { pageProgramsKey: () => "k", async syncPagePrograms() { throw new Error("programs boom"); }, async loadSpaceLibraryCatalog() { return []; }, async runningPageNornPrograms() { return []; } },
    "./page-co-write-instruction": { async tellPageCoWriter() { throw new Error("wake boom"); } },
    "@xmatrix/db": { ...db, PostgresPageRepository: class { async coWritersToWake() { return [{ conversationId: "c1", startedByUserId: "u-1", ended: false }]; } async reopenCoWriting() { return { reopened: true }; } } },
  });
  const env2 = captureErrorReports(t);
  const log2 = await capturingConsole(async () => {
    const { obj } = makeRelayPageObject(Ctor2, {
      programsSynced: null, programsSyncing: Promise.resolve(), factsSyncing: Promise.resolve(), programsProblem: null, programsFound: null,
      waking: new Set(), wakeAgain: false, wakeRunning: false, session: { async commit() { throw new Error("commit boom"); } },
    });
    obj.factsChanged({ kind: "user", id: "u-1", label: "Ann" });
    await obj.factsSyncing;
    await obj.syncPrograms("u-1", 0);
    await obj.wakeMissing();
    await obj.commitPending();
    await sendErrorReports();
  });
  assert.equal(log2.error.length, 0);
  assert.deepEqual(exceptionEvents(env2).map((e) => e.tags.operation).sort(), ["page.co_writers.wake", "page.facts.sync", "page.programs.sync", "page.session.commit"]);

  const env3 = captureErrorReports(t);
  await capturingConsole(async () => {
    const { obj } = makeRelayPageObject(loadMockedRelayPageSession(), {
      programsSyncing: Promise.resolve(), factsSyncing: Promise.resolve(),
      session: { async commit() { throw new PageControlError("page_body_too_large", 413, "too large"); } },
    });
    await obj.commitPending();
    await sendErrorReports();
  });
  assert.equal(exceptionEvents(env3).length, 0);
});

test("PageAssistantOutputReceiver: split markers, Page-issued turns, reconnect/cancel/permission fencing, cold retry, and image policy", async (t) => {
  async function setup({ native = false } = {}) {
    let now = 1_700_000_000_000;
    const clock = t.mock.method(Date, "now", () => now);
    const saved = new Map();
    let persisted;
    const requests = [];
    const sPorts = {
      loadHead: async () => HEAD, loadRevision: async () => HEAD.body,
      commit: async () => ({ revision: 2, headRevision: 2, kind: "edit", agentSuggestOnly: false }),
      persist: async (s) => { persisted = structuredClone(s); }, broadcast: () => {},
      send: (id, bytes) => { const dec = decoding.createDecoder(bytes); if (decoding.readVarUint(dec) === PAGE_MESSAGE_CO_WRITE) requests.push({ id, ...JSON.parse(decoding.readVarString(dec)) }); },
    };
    let session = new PageSession(sPorts);
    const sessions = [session];
    await session.ensureLoaded(WRITER);
    const join = (id) => session.connect({ id, principal: WRITER, canEdit: true, coWriter: true, acknowledged: true });
    if (native) join("page-socket");
    const turn = requests.find((r) => r.type === "turn");
    const target = turn ? { page: PAGE_ID, session: turn.outputSession, turn: turn.turn } : undefined;
    const writes = [];
    const ports = {
      load: async (k) => structuredClone(saved.get(k)), save: async (k, v) => saved.set(k, structuredClone(v)), admit: async () => true,
      write: async (tgt, w) => { assert.equal(tgt, PAGE_ID); writes.push(structuredClone(w)); return session.output(WRITER, w); },
    };
    const startedAt = now;
    const input = (seq, text) => ({ stream: "model-turn", startedAt, seq, ...(target ? { target } : {}), type: text === undefined ? "end" : "text", ...(text === undefined ? {} : { text }) });
    let receiver = new PageAssistantOutputReceiver();
    async function send(seq, text) {
      for (let i = 0; i < 100; i += 1) {
        const ack = await receiver.receive("run-generation", input(seq, text), ports);
        if (ack.status !== "limited") return ack;
        now += Math.max(1, ack.retryAfterMs ?? 0);
      }
      throw new Error("did not drain");
    }
    return {
      ports, input, send, writes, requests, join,
      disconnect: (id) => session.disconnect(id), setCanEdit: (v) => session.setCanEdit("page-socket", v),
      undo: () => session.undoCoWriting("channel", "human"), body: () => session.markdown(),
      restartRouter: () => { receiver = new PageAssistantOutputReceiver(); },
      restartPage: async () => { session.destroy(); session = new PageSession(sPorts); sessions.push(session); await session.ensureLoaded(WRITER, persisted); },
      advance: (ms) => { now += ms; },
      cleanup: () => { sessions.forEach((s) => s.destroy()); clock.mock.restore(); },
    };
  }

  // 1) Split char-by-char markers + idempotent retry + router restart.
  let h = await setup();
  try {
    const text = `ordinary ⟦write page:${PAGE_ID}⟧⟦after "Anchor"⟧\nHello 😀⟦/write⟧ end`;
    let seq = 0;
    for (const ch of text) {
      const ack = await h.send(seq, ch);
      assert.deepEqual([ack.status, ack.at], ["accepted", 1]);
      assert.deepEqual(await h.send(seq, ch), ack);
      if (seq % 7 === 0) h.restartRouter();
      seq += 1;
    }
    assert.equal((await h.send(seq)).status, "accepted");
    assert.equal(h.body(), "# Page\n\nAnchor\n\nHello 😀\n");
    assert.ok(h.writes.filter((w) => w.reply.type === "delta").every((w) => [...w.reply.text].length <= 10));
  } finally { h.cleanup(); }

  // 2) Native turn: target fencing, undo, reconnect rejection, cancel fencing, permission revoke.
  h = await setup({ native: true });
  try {
    assert.equal((await h.send(0, '⟦after "Anchor"⟧\nTogether 😀')).status, "accepted");
    const moved = { ...h.input(1, "x"), target: { ...h.input(1).target, session: "other" } };
    assert.equal((await new PageAssistantOutputReceiver().receive("run-generation", moved, h.ports)).status, "rejected");
    assert.equal((await h.send(1)).status, "accepted");
    assert.deepEqual([h.writes[0].reply.type, h.undo(), h.body()], ["answer", "undone", HEAD.body]);
  } finally { h.cleanup(); }

  h = await setup({ native: true });
  try {
    h.disconnect("page-socket");
    h.join("replacement-socket");
    assert.equal((await h.send(0, '⟦after "Anchor"⟧Stale')).status, "rejected");
  } finally { h.cleanup(); }

  h = await setup({ native: true });
  try {
    const orig = h.ports.write;
    let delayed;
    h.ports.write = async (p, op) => { const r = await orig(p, op); if (op.reply.type === "delta") { delayed = op; throw new Error("lost"); } return r; };
    await assert.rejects(h.send(0, '⟦after "Anchor"⟧Late'), /lost/u);
    h.ports.write = orig;
    assert.equal((await new PageAssistantOutputReceiver().receive("run-generation", { ...h.input(0), type: "cancel" }, h.ports)).status, "accepted");
    assert.equal((await orig(PAGE_ID, delayed)).status, "rejected");
    assert.equal((await h.send(1, "suffix")).status, "unknown");
  } finally { h.cleanup(); }

  h = await setup({ native: true });
  try {
    assert.equal((await h.send(0, '⟦after "Anchor"⟧First')).status, "accepted");
    h.setCanEdit(false);
    assert.equal((await h.send(1, " more")).status, "rejected");
  } finally { h.cleanup(); }

  // 3) Cold retry, cold page restart unknown, foreign/oversized/expired rejection, and local image policy.
  h = await setup();
  try {
    const orig = h.ports.write;
    let lose = true;
    h.ports.write = async (...args) => { const r = await orig(...args); if (lose && args[1].reply.type === "delta") { lose = false; throw new Error("response lost"); } return r; };
    const t0 = `⟦write page:${PAGE_ID}⟧⟦after "Anchor"⟧\nOnly once`;
    await assert.rejects(h.send(0, t0), /response lost/u);
    h.restartRouter();
    assert.deepEqual([(await h.send(0, t0)).status, (await h.send(1)).status, h.body()], ["accepted", "accepted", "# Page\n\nAnchor\n\nOnly once\n"]);
  } finally { h.cleanup(); }

  h = await setup();
  try {
    assert.equal((await h.send(0, `⟦write page:${PAGE_ID}⟧⟦after "Anchor"⟧\nFirst`)).status, "accepted");
    await h.restartPage();
    assert.equal((await h.send(1, " second")).status, "unknown");
    assert.equal((await new PageAssistantOutputReceiver().receive("run-generation", { ...h.input(1), type: "cancel" }, h.ports)).status, "accepted");
    assert.equal((await h.send(2, " third")).status, "unknown");
  } finally { h.cleanup(); }

  h = await setup();
  try {
    assert.equal(parsePageAssistantOutput({ ...h.input(0), type: "tool_result", text: "x" }), null);
    assert.equal(parsePageAssistantOutput(h.input(0, "😀".repeat(1025))), null);
    assert.equal((await h.send(1, `⟦write page:${PAGE_ID}⟧`)).status, "rejected");
    assert.equal((await h.send(0, "plain ![local](/tmp/outside.png)")).problems.length, 0);
    assert.equal((await h.send(0, `⟦write page:${PAGE_ID}⟧`)).status, "rejected");
    await h.send(1, `⟦write page:${PAGE_ID}⟧⟦after "Anchor"⟧\n![no](/tmp/no.png) ![yes](https://example.com/yes.png)\n\n\`![sample](/tmp/example.png)\``);
    const out = await h.send(2);
    assert.match(out.problems.join("\n"), /Images of local files/u);
    assert.doesNotMatch(h.body(), /no\.png/u);
    assert.match(h.body(), /https:\/\/example\.com\/yes\.png[\s\S]*`!\[sample\]\(\/tmp\/example\.png\)`/u);
    h.advance(31 * 60_000);
    assert.equal((await h.send(3, "late")).status, "rejected");
  } finally { h.cleanup(); }
});
