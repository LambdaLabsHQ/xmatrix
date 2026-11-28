import assert from "node:assert/strict";
import test from "node:test";

import { TEXT_TASK_INPUT_MAX_BYTES, TEXT_TASK_INSTRUCTION_MAX_BYTES } from "@xmatrix/protocol";
import { PAGE_BRIEFING_INSTRUCTION, pageBriefingInput, pageBriefingRequest, pageBriefingText } from "../src/page-briefing.ts";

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

test("what was written is shown as written, without the fence a harness wrapped it in", () => {
  assert.equal(pageBriefingText("  **最要紧的**是周活。\n\n其余照常。 page:p-1 \n"), "**最要紧的**是周活。\n\n其余照常。 page:p-1");
  assert.equal(pageBriefingText("```markdown\n周活 1 人。\n\n- 一\n- 二\n```"), "周活 1 人。\n\n- 一\n- 二");
  assert.equal(pageBriefingText("```\nplain\n```"), "plain");
  assert.equal(pageBriefingText("Uses `code` and\n```sh\nls\n```\ninside."), "Uses `code` and\n```sh\nls\n```\ninside.", "a fence inside the report stays");
  assert.equal(pageBriefingText(" \n "), null);
  assert.equal(pageBriefingText("字".repeat(20_000)).length, 12_000);
});
