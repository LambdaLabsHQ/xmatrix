import assert from "node:assert/strict";
import test from "node:test";
import {
  DatabaseCircuitOpenError,
  capacityRejectedAtStart,
  databaseReplayExhausted,
  lostBeforeCommit,
} from "@xmatrix/db";
import { compileCommonJsSourceModule } from "./support/commonjs-source-module.mjs";

const SOURCE = `after(2027-01-25T09:00:00Z)->wait\nsay(@Daniel, "check")`;
const BODY = `# Page\n\n\`\`\`norn run check\n${SOURCE}\n\`\`\`\n`;
const REMOVED = "Removed from its page";

async function sync(program, body = BODY, { restoreResult = true, programs, onStart } = {}) {
  const calls = [];
  const list = programs ?? (program ? [program] : []);
  const load = await compileCommonJsSourceModule(new URL("../src/norn-page-programs.ts", import.meta.url));
  const hostMod = await import("../src/norn-host.ts");
  const evalMod = await import("../src/norn-evaluated-value.ts");
  const traceMod = await import("../src/norn-trace.ts");
  const valueMod = await import("../src/vendor/norn/runtime/value.ts");
  const { syncPagePrograms, messageProgramStatuses } = load(name => ({
    "@xmatrix/db": {
      DatabaseCircuitOpenError,
      capacityRejectedAtStart,
      databaseReplayExhausted,
      lostBeforeCommit,
      NORN_REMOVED_FROM_PAGE: REMOVED,
      PostgresNornProgramRepository: class {
        async start(input) {
          calls.push(["start", input.programId]);
          if (onStart) await onStart(input);
        }
        async restore(input) { calls.push(["restore", input.programId]); return restoreResult; }
        async revise(input) { calls.push(["revise", input.programId]); }
        async remove(input) { calls.push(["remove", input.programId]); }
        async clearPageEndWaits(input) { calls.push(["clearPageEndWaits", input.channelId]); }
      },
      PostgresPageRepository: class {
        async read() { return { page: { title: "Page", body } }; }
        async libraryPages() { return { pages: [] }; }
        async link() {}
      },
      readDeletedConversations: async () => new Set(),
      readMessageNornPrograms: async () => list.map((item, blockIndex) => ({ ...item, blockIndex })),
      readNornRequest: async () => undefined,
      readPageNornPrograms: async () => list,
    },
    // The sync's own collaborators: the ids it derives are its inputs joined, so a new run's id shows its number.
    "./app-connectors": { getAppConnectorProvider: () => undefined },
    "./deterministic-id": { deterministicConversationId: async (...parts) => parts.join(":") },
    "./norn-branches": { ensureAndWakeNornBranches: async () => {} },
    "./norn-evaluated-value": evalMod,
    "./norn-facts": { seedPageFactsForProgram: async () => {}, revalidatePageFactHolds: async () => [] },
    "./norn-host": hostMod, "./norn-trace": traceMod, "./vendor/norn/runtime/value": valueMod, "./norn-plan": { nornFlow: () => [{ kind: "end", failed: false, result: "" }] },
    "./product-message-append": { dispatchProductMessageAppend: async () => new Response(null, { status: 200 }) },
    "./system-conversation": { openConversation: async () => {} },
    "./page-restriction": { effectivelyRestricted: async () => false },
    "./postgres-authority-fleet": { createPostgresAuthorityDatabase: () => ({}) },
    "./postgres-message-authority": { postgresMessageRoute: async () => ({}) },
    "./agent-launch-coordinator-wake": { wakeAgentLaunchCoordinator: async () => {} },
  })[name]);
  await syncPagePrograms({}, { spaceId: "s", pageId: "p", userId: "u" });
  return { calls, messageProgramStatuses };
}

const program = (over) => ({ name: "check", programId: "norn-page:run-1", channelId: "ch", source: SOURCE, runs: 1,
  state: "running", stopReason: null, ledger: { ended: null }, ...over });

test("an unchanged running block is left alone", async () => {
  assert.deepEqual((await sync(program({}))).calls, []);
});

test("a block restored unchanged before its removal ended the program calls the removal off", async () => {
  assert.deepEqual((await sync(program({ stopReason: REMOVED }))).calls, [["restore", "norn-page:run-1"]]);
});

test("a block restored right as draining finished falls through to start a new run", async () => {
  const { calls } = await sync(program({ stopReason: REMOVED }), BODY, { restoreResult: false });
  assert.equal(calls.length, 2);
  assert.deepEqual(calls[0], ["restore", "norn-page:run-1"]);
  assert.equal(calls[1][0], "start");
  assert.match(calls[1][1], /:2$/);
});

test("a draining program reports state draining with no future flow steps", async () => {
  const { messageProgramStatuses } = await sync(program({ stopReason: REMOVED }), "# Page\n");
  const [status] = await messageProgramStatuses({}, { spaceId: "s", programId: "norn-page:run-1", userId: "u" });
  assert.equal(status.state, "draining");
  assert.deepEqual(status.next, []);
});

test("a block restored unchanged after its removal ended the program runs it again", async () => {
  const { calls } = await sync(program({ state: "failed", ledger: { ended: { at: 1, status: "failed", result: null, error: REMOVED } } }));
  assert.equal(calls.length, 1);
  assert.equal(calls[0][0], "start");
  assert.match(calls[0][1], /:2$/);
});

test("an unchanged block whose program ended on its own does not run again", async () => {
  assert.deepEqual((await sync(program({ state: "completed", ledger: { ended: { at: 1, status: "completed", result: null, error: null } } }))).calls, []);
});

test("removing a failed program block from its page clears lingering norn-end waits", async () => {
  assert.deepEqual(
    (await sync(program({ state: "failed", ledger: { ended: { at: 1, status: "failed", result: null, error: "runtime error" } } }), "# Page\n")).calls,
    [["clearPageEndWaits", "ch"]],
  );
});

// XMATRIX-HUB-JD: when PostgreSQL is unavailable (53300 or circuit open), abort
// syncing remaining programs immediately and preserve the typed database error.
test("XMATRIX-HUB-JD: syncPagePrograms aborts immediately on database unavailability without hammering remaining programs", async () => {
  const twoBlocks = `# Page\n\n\`\`\`norn run first\n${SOURCE}\n\`\`\`\n\n\`\`\`norn run second\n${SOURCE}\n\`\`\`\n`;
  for (const dbFailure of [
    new DatabaseCircuitOpenError("shard-0", 1_000),
    Object.assign(new Error("remaining connection slots are reserved for roles with the SUPERUSER attribute"), { code: "53300" }),
  ]) {
    let attempts = 0;
    await assert.rejects(
      sync(null, twoBlocks, {
        programs: [],
        onStart: async () => {
          attempts += 1;
          throw dbFailure;
        },
      }),
      (error) => error === dbFailure,
    );
    assert.equal(attempts, 1, "must stop after first database unavailability failure");
  }
});
