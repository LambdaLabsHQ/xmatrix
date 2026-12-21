import assert from "node:assert/strict";
import test from "node:test";

import { TEXT_TASK_INPUT_MAX_BYTES, TEXT_TASK_INSTRUCTION_MAX_BYTES } from "@xmatrix/protocol";
import { briefingOffsetMinutes, briefingTimeZone, PAGE_BRIEFING_INSTRUCTION, pageBriefingBody, pageBriefingInput,
  pageBriefingRequest } from "../src/page-briefing.ts";

const bytes = (text) => new TextEncoder().encode(text).length;
const change = (pageId, path, before, after) => ({ pageId, path, summary: null, fromRevision: 1, revision: 2,
  at: "2026-11-28T10:00:00.000Z", before, after });

test("a briefing execution's id names the Space and what it was written from", () => {
  const hash = "ab".repeat(32);
  const id = `page-briefing:space-1:${hash}:00000000-0000-4000-8000-000000000001`;
  assert.deepEqual(pageBriefingRequest(id), { spaceId: "space-1", sourceHash: hash });
  for (const other of ["page-summary:space-1:page-1:42:00000000-0000-4000-8000-000000000001", `page-briefing:space-1:${hash}`,
    "page-briefing:space-1:short:00000000-0000-4000-8000-000000000001", `${id}:more`]) assert.equal(pageBriefingRequest(other), null);
});

test("the instruction fits a text task, and asks for the writer's own shape and judgment", () => {
  assert.ok(bytes(PAGE_BRIEFING_INSTRUCTION) <= TEXT_TASK_INSTRUCTION_MAX_BYTES);
  assert.match(PAGE_BRIEFING_INSTRUCTION, /page:/u, "it says how a page is named so the reader can open it");
});

const STRETCH = { from: "2026-11-27T16:00:00.000Z", to: "2026-11-28T16:00:00.000Z", now: Date.parse("2026-11-28T01:30:00.000Z"),
  offsetMinutes: 480 };

test("the writer reads the stretch in its reader's time, how the workspace stands, then each changed page under its place and its reference", () => {
  const input = pageBriefingInput([
    change("p-relay", ["Company", "Relay"], "# Relay\n\nPlanned\n", "# Relay\n\nOn beta\n\nTwo users\n"),
    change("p-plan", ["Company"], "", "# Company\n\nGoal: 100 users\n"),
  ], [{ path: ["Company"], summary: "Goal: 100 users by December" }, { path: ["Company", "Relay"], summary: "On beta, two users" }], STRETCH);
  assert.equal(input, [
    '<stretch from="2026-11-28 00:00 UTC+08:00" to="2026-11-29 00:00 UTC+08:00" now="2026-11-28 09:30 UTC+08:00" />', "",
    "<workspace>", "- Company: Goal: 100 users by December", "- Company › Relay: On beta, two users", "</workspace>", "",
    "<changes>", "## Company › Relay (page:p-relay)", "- Planned", "+ On beta", "+ Two users", "",
    "## Company (page:p-plan)", "+ # Company", "+ Goal: 100 users", "</changes>"].join("\n"));
  // West of UTC, and a zone on the half hour.
  assert.match(pageBriefingInput([], [], { ...STRETCH, offsetMinutes: -300 }), /now="2026-11-27 20:30 UTC-05:00"/u);
  assert.match(pageBriefingInput([], [], { ...STRETCH, offsetMinutes: 330 }), /now="2026-11-28 07:00 UTC\+05:30"/u);
});

test("the changes share the room a task has: a short one is shown whole, the long ones divide what is left", () => {
  const long = (letter) => Array.from({ length: 40_000 }, (_, line) => `${letter} line ${line}`).join("\n");
  const input = pageBriefingInput([change("p-a", ["A"], "", long("a")), change("p-b", ["B"], "", "# B\n\nShort and whole\n"),
    change("p-c", ["C"], "", long("c"))], [], STRETCH);
  assert.ok(bytes(input) <= TEXT_TASK_INPUT_MAX_BYTES, `${bytes(input)} bytes`);
  assert.match(input, /\+ Short and whole/u);
  const part = (pageId) => input.slice(input.indexOf(`(page:${pageId})`)).split("\n\n## ")[0];
  assert.ok(Math.abs(bytes(part("p-a")) - bytes(part("p-c"))) < 2_000, "the two long changes get the same room");
  assert.ok(bytes(part("p-a")) > 90_000, "and it is most of the room there is");
  // Text that is three bytes a character is cut by bytes, not by characters.
  const wide = pageBriefingInput([change("p-w", ["W"], "", Array.from({ length: 60_000 }, () => "这是一行很长的中文改动内容").join("\n"))], [], STRETCH);
  assert.ok(bytes(wide) <= TEXT_TASK_INPUT_MAX_BYTES, `${bytes(wide)} bytes`);
});

test("what the writer answered is read as the briefing it is: its parts named, its words left as written", () => {
  const answer = { lead: "交付很多，但两条业务线在变弱。",
    items: [{ topic: "xMatrix", tone: "risk", figures: ["周活 2→1", "付费 0"], body: "第一位外部用户 7 轮没有动静。\n\n我会先修首字。",
      pages: ["page:p-1", "p-2", "p-2"] }],
    notes: [{ label: "成本", text: "DO 时长降 96%。", pages: ["p-3"] }],
    calls: [{ title: "QA profile", text: "挡着每日验收，建议最先办。", urgency: "now", pages: ["p-4"] }] };
  const read = { lead: answer.lead,
    items: [{ topic: "xMatrix", tone: "risk", figures: ["周活 2→1", "付费 0"], body: "第一位外部用户 7 轮没有动静。\n\n我会先修首字。", pages: ["p-1", "p-2"] }],
    notes: [{ label: "成本", text: "DO 时长降 96%。", pages: ["p-3"] }],
    calls: [{ title: "QA profile", text: "挡着每日验收，建议最先办。", urgency: "now", pages: ["p-4"] }] };
  assert.deepEqual(pageBriefingBody(JSON.stringify(answer)), read, "a page is named by its id, with or without page:, once");
  // The fence a harness wrapped it in, or words around it, are not part of it.
  assert.deepEqual(pageBriefingBody("```json\n" + JSON.stringify(answer, null, 2) + "\n```"), read);
  assert.deepEqual(pageBriefingBody("Here is the briefing:\n" + JSON.stringify(answer) + "\nDone."), read);
  // Every part is there only when the stretch has it: a quiet day is a lead alone.
  assert.deepEqual(pageBriefingBody('{"lead":"A quiet day."}'), { lead: "A quiet day.", items: [], notes: [], calls: [] });
  // A part of the wrong shape is left out, a tone nobody knows is a note, and what is missing has its plainest value.
  assert.deepEqual(pageBriefingBody(JSON.stringify({ lead: 7, items: [{ topic: "A", tone: "loud", body: "Said." }, { topic: "No body" }, "text"],
    notes: [{ text: "Kept" }, { label: "No text" }], calls: [{ title: "Decide", urgency: "whenever" }, { text: "No title" }] })),
  { lead: null, items: [{ topic: "A", tone: "note", figures: [], body: "Said.", pages: [] }],
    notes: [{ label: null, text: "Kept", pages: [] }], calls: [{ title: "Decide", text: "", urgency: "soon", pages: [] }] });
  // A writer that runs on is cut, not refused.
  const long = pageBriefingBody(JSON.stringify({ items: Array.from({ length: 20 }, (_, at) => ({ topic: `T${at}`, tone: "win", body: "字".repeat(5_000),
    figures: ["a", "b", "c", "d"], pages: Array.from({ length: 12 }, (_, page) => `p-${page}`) })) }));
  assert.deepEqual([long.items.length, long.items[0].body.length, long.items[0].figures.length, long.items[0].pages.length], [8, 2_400, 3, 6]);
  // Nothing that can be shown: prose that is no JSON, an empty object, parts with nothing in them.
  for (const text of ["今天交付很多。", "{}", '{"items":[],"notes":[],"calls":[]}', '{"lead":"  "}', "```json\n{broken\n```", " "]) {
    assert.equal(pageBriefingBody(text), null, text);
  }
});

test("the writer is told the stretch by its reader's clock as of the moment, also on a day their clock is set", () => {
  const offset = (now, timeZone) => briefingOffsetMinutes(Date.parse(now), timeZone);
  assert.equal(offset("2026-11-28T20:14:00.000Z", "Asia/Shanghai"), 480);
  assert.equal(offset("2026-11-28T20:14:30.500Z", "Asia/Kolkata"), 330);
  assert.equal(offset("2026-11-28T20:14:00.000Z", "UTC"), 0);
  // Before and after the clock is set forward, and set back.
  assert.equal(offset("2026-03-08T06:00:00.000Z", "America/New_York"), -300);
  assert.equal(offset("2026-03-08T18:00:00.000Z", "America/New_York"), -240);
  assert.equal(offset("2026-11-01T18:00:00.000Z", "America/New_York"), -300);
});

test("a time zone is taken by a name the runtime knows", () => {
  for (const zone of ["Asia/Shanghai", "America/New_York", "UTC"]) assert.equal(briefingTimeZone(zone), zone);
  for (const other of ["Mars/Olympus", "", " ", 480, null, undefined, "x".repeat(65)]) assert.equal(briefingTimeZone(other), null, String(other));
});

// XMATRIX-HUB-JP: writeDueBriefings must stop iterating remaining readers on a
// shard once PostgreSQL is unavailable (53300 / open circuit) and propagate a
// single structured database error directly instead of wrapping it in AggregateError.
test("writeDueBriefings short-circuits on DB unavailability and preserves single structured error (XMATRIX-HUB-JP)", async () => {
  const db = await import("@xmatrix/db");
  const protocol = await import("@xmatrix/protocol");
  const { loadCommonJsSourceModule } = await import("./support/commonjs-source-module.mjs");

  // Case 1: dueBriefingReaders throws a 53300 capacity error -> rethrown directly (not AggregateError).
  const capacityError = Object.assign(new Error("remaining connection slots are reserved"), { code: "53300" });
  const circuitError = new db.DatabaseCircuitOpenError("shard-0", 1_000);
  const taken = [];
  const loadBriefing = async ({ dueReaders, takeReader }) => loadCommonJsSourceModule(
    new URL("../src/page-briefing.ts", import.meta.url),
    (name) => ({
      "@xmatrix/db": { ...db, dueBriefingReaders: dueReaders },
      "@xmatrix/protocol": protocol,
      "./page-summary": {
        pageChangeLines: () => [],
        summaryPages: () => ({
          takeBriefingReader: takeReader,
          briefingReaderDueAt: async () => {},
        }),
      },
      "./postgres-authority-fleet": {
        createPostgresAuthorityFleet: () => ({ physicalShards: [{ shardId: "shard-0", database: {} }] }),
      },
      "./text-task-machines": { issueTextTask: async () => {}, textTaskMachines: async function* () {} },
    })[name],
  );

  const singleShardFail = await loadBriefing({
    dueReaders: async () => { throw capacityError; },
    takeReader: async () => null,
  });
  await assert.rejects(() => singleShardFail.writeDueBriefings({}), (err) => {
    assert.equal(err, capacityError, "single DB failure must not be wrapped in AggregateError");
    return true;
  });

  // Case 2: takeBriefingReader throws DatabaseCircuitOpenError on reader 1 -> stops before reader 2.
  const midShardFail = await loadBriefing({
    dueReaders: async () => [
      { spaceId: "space-1", userId: "user-1", timeZone: "UTC" },
      { spaceId: "space-2", userId: "user-2", timeZone: "UTC" },
    ],
    takeReader: async ({ spaceId }) => {
      taken.push(spaceId);
      throw circuitError;
    },
  });
  await assert.rejects(() => midShardFail.writeDueBriefings({}), (err) => {
    assert.equal(err, circuitError, "circuit-open error must propagate directly");
    return true;
  });
  assert.deepEqual(taken, ["space-1"], "must not hammer remaining due readers after circuit opens");
});
