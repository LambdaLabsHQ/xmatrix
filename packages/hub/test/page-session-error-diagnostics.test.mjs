import assert from "node:assert/strict";
import test from "node:test";
import { DurableObject } from "cloudflare:workers";
import { sendErrorReports } from "@xmatrix/protocol/error-reporting";
import * as db from "@xmatrix/db";

import * as serverErrorDiagnostic from "../src/server-error-diagnostic.ts";
import { compileCommonJsSourceModule } from "./support/commonjs-source-module.mjs";
import { captureErrorReports, exceptionEvents } from "./support/error-reports.mjs";

const pageSessionModule = await compileCommonJsSourceModule(new URL("../src/page-session-do.ts", import.meta.url));

function loadRelayPageSession(overrides = {}) {
  const defaults = {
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
    "./norn-page-programs": {
      pageProgramsKey: () => "k",
      async syncPagePrograms() { return []; },
      async loadSpaceLibraryCatalog() { return []; },
      async runningPageNornPrograms() { return []; },
    },
    "./agent-launch-coordinator-wake": { async wakeAgentLaunchCoordinator() {} },
    "./channel-block-do-host": { ChannelBlockDoHost: class {}, isChannelBlockSocket: () => false },
    "./page-session-id": { pageSessionId: () => "page-session" },
  };
  const modules = { ...defaults, ...overrides };
  return pageSessionModule((name) => {
    if (Object.hasOwn(modules, name)) return modules[name];
    throw new Error(`Unexpected import in page-session-do.ts test: ${name}`);
  }).RelayPageSession;
}

// XMATRIX-HUB-85: RelayPageSession background tasks must report real exception
// causes and database evidence via captureServerErrorDiagnostic rather than
// blind console.error frames whose prose/ids are scrubbed by CaptureConsole.
test("RelayPageSession.startSummaryDue reports original exception and DB evidence without blind console.error", async (t) => {
  const dbError = Object.assign(new Error("Query read timeout"), { code: "QUERY_READ_TIMEOUT" });
  const database = db.createAuthorityDatabase({
    connectionString: "postgres://fixture",
    shardId: "shard-0",
    clientFactory: () => ({
      connect: async () => {},
      end: async () => {},
      async query(input) {
        if (typeof input === "object") throw dbError;
        return { rows: [] };
      },
    }),
  });
  let root;
  try {
    await database.transaction(
      { requestId: "req-1", operation: "machine.command.issue" },
      tx => tx.query({ name: "machine_control_issue_v1", text: "SELECT 1", maxRows: 1 }),
    );
  } catch (error) {
    root = error;
  }

  const RelayPageSession = loadRelayPageSession({
    "./page-summary": { async startPageSummary() { throw root; } },
  });

  const envelopes = captureErrorReports(t);
  const errors = [];
  const warnings = [];
  const origError = console.error;
  const origWarn = console.warn;
  console.error = (...args) => errors.push(args);
  console.warn = (...args) => warnings.push(args);
  try {
    const object = Object.create(RelayPageSession.prototype);
    Object.assign(object, {
      spaceId: "space-1",
      pageId: "page-1",
      env: {},
      summaryStarting: null,
      ctx: {
        getWebSockets: () => [],
        storage: { get: async () => undefined, put: async () => {}, delete: async () => {} },
      },
    });
    await object.summaryDue();
    await sendErrorReports();
  } finally {
    console.error = origError;
    console.warn = origWarn;
  }

  assert.equal(errors.length, 0, "startSummaryDue must not emit blind console.error");
  assert.equal(warnings.length, 1);
  assert.equal(warnings[0][1].event, "page.summary.start");

  const reported = exceptionEvents(envelopes);
  assert.equal(reported.length, 1);
  assert.equal(reported[0].tags.operation, "page.summary.start");
  assert.equal(reported[0].exception.values[0].value, "Query read timeout");
  assert.match(reported[0].extra.diagnosticId, /^diag_[0-9a-f-]{36}$/u);
  assert.ok(
    typeof reported[0].extra.database_failure_1 === "string" &&
      reported[0].extra.database_failure_1.includes("machine.command.issue"),
    "split database failure extra must survive Sentry normalization",
  );
});

test("RelayPageSession background commit, programs, facts, and co-writer wake failures avoid blind console.error", async (t) => {
  const RelayPageSession = loadRelayPageSession({
    "./norn-facts": { async syncPageFacts() { throw new Error("facts boom"); } },
    "./norn-page-programs": {
      pageProgramsKey: () => "k",
      async syncPagePrograms() { throw new Error("programs boom"); },
      async loadSpaceLibraryCatalog() { return []; },
      async runningPageNornPrograms() { return []; },
    },
    "./page-co-write-instruction": { async tellPageCoWriter() { throw new Error("wake boom"); } },
    "@xmatrix/db": {
      ...db,
      PostgresPageRepository: class {
        async coWritersToWake() { return [{ conversationId: "conv-1", startedByUserId: "u-1", ended: false }]; }
        async reopenCoWriting() { return { reopened: true }; }
      },
    },
  });

  const envelopes = captureErrorReports(t);
  const errors = [];
  const origError = console.error;
  const origWarn = console.warn;
  console.error = (...args) => errors.push(args);
  console.warn = () => {};
  try {
    const object = Object.create(RelayPageSession.prototype);
    Object.assign(object, {
      spaceId: "space-1",
      pageId: "page-1",
      env: {},
      programsSynced: null,
      programsSyncing: Promise.resolve(),
      factsSyncing: Promise.resolve(),
      programsProblem: null,
      programsFound: null,
      waking: new Set(),
      wakeAgain: false,
      wakeRunning: false,
      session: { async commit() { throw new Error("commit boom"); } },
      ctx: {
        getWebSockets: () => [],
        waitUntil: () => {},
        storage: {
          get: async () => undefined,
          put: async () => {},
          delete: async () => {},
          getAlarm: async () => null,
          setAlarm: async () => {},
        },
      },
    });
    object.factsChanged({ kind: "user", id: "u-1", label: "Ann" });
    await object.factsSyncing;
    await object.syncPrograms("u-1", 0);
    await object.wakeMissing();
    await object.commitPending();
    await sendErrorReports();
  } finally {
    console.error = origError;
    console.warn = origWarn;
  }

  assert.equal(errors.length, 0, "RelayPageSession background tasks must not emit blind console.error");
  const ops = exceptionEvents(envelopes).map(event => event.tags.operation).sort();
  assert.deepEqual(ops, [
    "page.co_writers.wake",
    "page.facts.sync",
    "page.programs.sync",
    "page.session.commit",
  ]);
});

// XMATRIX-HUB-FW: answered page-size refusals keep edits pending and must not open a Hub issue.
test("RelayPageSession.commitPending skips Sentry for answered page_body_too_large refusals", async (t) => {
  const RelayPageSession = loadRelayPageSession();
  const envelopes = captureErrorReports(t);
  const origError = console.error;
  const origWarn = console.warn;
  console.error = () => {};
  console.warn = () => {};
  try {
    const object = Object.create(RelayPageSession.prototype);
    Object.assign(object, {
      spaceId: "space-1",
      pageId: "page-1",
      env: {},
      programsSyncing: Promise.resolve(),
      factsSyncing: Promise.resolve(),
      session: {
        async commit() {
          throw new db.PageControlError("page_body_too_large", 413, "A page is at most 256 KiB of markdown");
        },
      },
      ctx: {
        getWebSockets: () => [],
        storage: { get: async () => undefined, put: async () => {}, delete: async () => {} },
      },
    });
    await object.commitPending();
    await sendErrorReports();
  } finally {
    console.error = origError;
    console.warn = origWarn;
  }

  assert.equal(exceptionEvents(envelopes).length, 0, "answered 413 must not report page.session.commit");
});
