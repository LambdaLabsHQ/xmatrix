import assert from "node:assert/strict";
import test from "node:test";
import {
  DatabaseCircuitOpenError,
  PageControlError,
  capacityRejectedAtStart,
  databaseReplayExhausted,
  dueBriefingReaders,
  lostBeforeCommit,
} from "@xmatrix/db";
const db = {
  DatabaseCircuitOpenError,
  PageControlError,
  capacityRejectedAtStart,
  databaseReplayExhausted,
  dueBriefingReaders,
  lostBeforeCommit,
};
import {
  PAGE_BRIEFING_TONES,
  PAGE_BRIEFING_WINDOWS,
  TEXT_TASK_CLAIM_TTL_MS,
  TEXT_TASK_INPUT_MAX_BYTES as __proto_TEXT_TASK_INPUT_MAX_BYTES,
  pageBriefingWindow,
  parseTextTaskRequest,
  postgresJsonText,
  sha256Hex,
  sliceCodeUnitsSafe,
  utf8ByteLength,
} from "@xmatrix/protocol";
const protocol = {
  PAGE_BRIEFING_TONES,
  PAGE_BRIEFING_WINDOWS,
  TEXT_TASK_CLAIM_TTL_MS,
  TEXT_TASK_INPUT_MAX_BYTES: __proto_TEXT_TASK_INPUT_MAX_BYTES,
  pageBriefingWindow,
  parseTextTaskRequest,
  postgresJsonText,
  sha256Hex,
  sliceCodeUnitsSafe,
  utf8ByteLength,
};
import { TEXT_TASK_INPUT_MAX_BYTES, TEXT_TASK_INSTRUCTION_MAX_BYTES } from "@xmatrix/protocol";
import {
  briefingOffsetMinutes, briefingTimeZone, PAGE_BRIEFING_INSTRUCTION,
  pageBriefingBody, pageBriefingInput, pageBriefingRequest,
} from "../src/page-briefing.ts";
import {
  analyzePageEditForDelivery, formatPageEditUpdateBody, pageEditConversationWakePolicy,
  resolvePageEditTargetConversations, selectPageEditRestingWakePlan,
} from "../src/page-change-delivery.ts";
import {
  PAGE_SUMMARY_INSTRUCTION, pageSummaryAnswer, pageSummaryChange,
  pageSummaryInput, pageSummaryLine, pageSummaryRequest,
} from "../src/page-summary.ts";
import { attachConversationToPage } from "../src/product-page-attachment.ts";
import { loadCommonJsSourceModule } from "./support/commonjs-source-module.mjs";

const bytes = (text) => new TextEncoder().encode(text).length;
const change = (pageId, path, before, after) => ({ pageId, path, summary: null, fromRevision: 1, revision: 2, at: "2026-11-28T10:00:00.000Z", before, after });
const STRETCH = { from: "2026-11-27T16:00:00.000Z", to: "2026-11-28T16:00:00.000Z", now: Date.parse("2026-11-28T01:30:00.000Z"), offsetMinutes: 480 };

test("page briefing request IDs, budget-bounded input, structured answer parsing, and timezone offsets", () => {
  const hash = "ab".repeat(32);
  const id = `page-briefing:space-1:${hash}:00000000-0000-4000-8000-000000000001`;
  assert.deepEqual(pageBriefingRequest(id), { spaceId: "space-1", sourceHash: hash });
  for (const bad of ["page-summary:space-1:page-1:42:00000000-0000-4000-8000-000000000001", `page-briefing:space-1:${hash}`, "page-briefing:space-1:short:00000000-0000-4000-8000-000000000001", `${id}:more`]) {
    assert.equal(pageBriefingRequest(bad), null);
  }
  assert.ok(bytes(PAGE_BRIEFING_INSTRUCTION) <= TEXT_TASK_INSTRUCTION_MAX_BYTES);
  assert.match(PAGE_BRIEFING_INSTRUCTION, /page:/u);

  const input = pageBriefingInput(
    [change("p-relay", ["Company", "Relay"], "# Relay\n\nPlanned\n", "# Relay\n\nOn beta\n\nTwo users\n"), change("p-plan", ["Company"], "", "# Company\n\nGoal: 100 users\n")],
    [{ path: ["Company"], summary: "Goal: 100 users by December" }, { path: ["Company", "Relay"], summary: "On beta, two users" }],
    STRETCH,
  );
  assert.match(input, /<stretch from="2026-11-28 00:00 UTC\+08:00" to="2026-11-29 00:00 UTC\+08:00" now="2026-11-28 09:30 UTC\+08:00" \/>/u);
  assert.match(input, /## Company › Relay \(page:p-relay\)\n- Planned\n\+ On beta\n\+ Two users/u);
  assert.match(pageBriefingInput([], [], { ...STRETCH, offsetMinutes: -300 }), /now="2026-11-27 20:30 UTC-05:00"/u);
  assert.match(pageBriefingInput([], [], { ...STRETCH, offsetMinutes: 330 }), /now="2026-11-28 07:00 UTC\+05:30"/u);

  const long = (letter) => Array.from({ length: 40_000 }, (_, i) => `${letter} line ${i}`).join("\n");
  const bounded = pageBriefingInput([change("p-a", ["A"], "", long("a")), change("p-b", ["B"], "", "# B\n\nShort and whole\n"), change("p-c", ["C"], "", long("c"))], [], STRETCH);
  assert.ok(bytes(bounded) <= TEXT_TASK_INPUT_MAX_BYTES && /\+ Short and whole/u.test(bounded));
  const part = (pid) => bounded.slice(bounded.indexOf(`(page:${pid})`)).split("\n\n## ")[0];
  assert.ok(Math.abs(bytes(part("p-a")) - bytes(part("p-c"))) < 2_000 && bytes(part("p-a")) > 90_000);
  assert.ok(bytes(pageBriefingInput([change("p-w", ["W"], "", Array.from({ length: 60_000 }, () => "这是一行很长的中文改动内容").join("\n"))], [], STRETCH)) <= TEXT_TASK_INPUT_MAX_BYTES);

  // XMATRIX-HUB-KC regression: 200 changed pages with multi-byte nested CJK paths + 32 KiB workspace standing
  // + large diffs must stay within TEXT_TASK_INPUT_MAX_BYTES (even after postgresJsonText sanitization).
  const manyChanges = Array.from({ length: 200 }, (_, i) => change(
    `00000000-0000-4000-8000-${String(i).padStart(12, "0")}`,
    ["公司根页", "运营与基础设施与产品线进展", `第${i}个长标题页面记录与决策\ud83d`],
    "",
    Array.from({ length: 60 }, (_, lineNo) => `第${i}页改动行 ${lineNo}: 这是用于验证总字节预算的中文内容\u0000\ud83d`).join("\n"),
  ));
  const fullStanding = Array.from({ length: 200 }, (_, i) => ({
    path: ["公司根页", "运营与基础设施", `页面${i}`],
    summary: `摘要${i}：${"当前状态与关键数字指标记录".repeat(8)}\ud83d`,
  }));
  const denseInput = pageBriefingInput(manyChanges, fullStanding, STRETCH);
  assert.ok(bytes(denseInput) <= TEXT_TASK_INPUT_MAX_BYTES);
  assert.ok(bytes(protocol.postgresJsonText(denseInput)) <= TEXT_TASK_INPUT_MAX_BYTES);
  assert.doesNotThrow(() => protocol.parseTextTaskRequest({
    requestId: id,
    presetId: "codex",
    instruction: PAGE_BRIEFING_INSTRUCTION,
    input: protocol.postgresJsonText(denseInput),
  }));
  // Extreme path/page count where headings alone would exceed budget still stays bounded.
  const extremeHeadings = Array.from({ length: 600 }, (_, i) => change(
    `10000000-0000-4000-8000-${String(i).padStart(12, "0")}`,
    ["根页", "超长嵌套分类标题".repeat(30), `子页${i}`],
    "",
    `+ line ${i}`,
  ));
  assert.ok(bytes(pageBriefingInput(extremeHeadings, fullStanding, STRETCH)) <= TEXT_TASK_INPUT_MAX_BYTES);

  const answer = {
    lead: "交付很多。",
    items: [{ topic: "xMatrix", tone: "risk", figures: ["周活 2→1"], body: "正文。", pages: ["page:p-1", "p-2", "p-2"] }],
    notes: [{ label: "成本", text: "降 96%。", pages: ["p-3"] }],
    calls: [{ title: "QA", text: "先办。", urgency: "now", pages: ["p-4"] }],
  };
  const expected = { ...answer, items: [{ ...answer.items[0], pages: ["p-1", "p-2"] }] };
  assert.deepEqual(pageBriefingBody(JSON.stringify(answer)), expected);
  assert.deepEqual(pageBriefingBody(`\`\`\`json\n${JSON.stringify(answer, null, 2)}\n\`\`\``), expected);
  assert.deepEqual(pageBriefingBody(`Here:\n${JSON.stringify(answer)}\nDone.`), expected);
  assert.deepEqual(pageBriefingBody('{"lead":"A quiet day."}'), { lead: "A quiet day.", items: [], notes: [], calls: [] });
  assert.deepEqual(
    pageBriefingBody(JSON.stringify({ lead: 7, items: [{ topic: "A", tone: "loud", body: "Said." }, { topic: "No body" }, "x"], notes: [{ text: "Kept" }, { label: "x" }], calls: [{ title: "D", urgency: "whenever" }, { text: "x" }] })),
    { lead: null, items: [{ topic: "A", tone: "note", figures: [], body: "Said.", pages: [] }], notes: [{ label: null, text: "Kept", pages: [] }], calls: [{ title: "D", text: "", urgency: "soon", pages: [] }] },
  );
  const capped = pageBriefingBody(JSON.stringify({ items: Array.from({ length: 20 }, (_, i) => ({ topic: `T${i}`, tone: "win", body: "字".repeat(5_000), figures: ["a", "b", "c", "d"], pages: Array.from({ length: 12 }, (_, p) => `p-${p}`) })) }));
  assert.deepEqual([capped.items.length, capped.items[0].body.length, capped.items[0].figures.length, capped.items[0].pages.length], [8, 2_400, 3, 6]);
  for (const bad of ["今天交付很多。", "{}", '{"items":[],"notes":[],"calls":[]}', '{"lead":"  "}', "```json\n{broken\n```", " "]) assert.equal(pageBriefingBody(bad), null, bad);

  for (const [iso, tz, want] of [
    ["2026-11-28T20:14:00.000Z", "Asia/Shanghai", 480], ["2026-11-28T20:14:30.500Z", "Asia/Kolkata", 330],
    ["2026-11-28T20:14:00.000Z", "UTC", 0], ["2026-03-08T06:00:00.000Z", "America/New_York", -300],
    ["2026-03-08T18:00:00.000Z", "America/New_York", -240], ["2026-11-01T18:00:00.000Z", "America/New_York", -300],
  ]) assert.equal(briefingOffsetMinutes(Date.parse(iso), tz), want);
  for (const z of ["Asia/Shanghai", "America/New_York", "UTC"]) assert.equal(briefingTimeZone(z), z);
  for (const z of ["Mars/Olympus", "", " ", 480, null, undefined, "x".repeat(65)]) assert.equal(briefingTimeZone(z), null);
});

test("writeDueBriefings short-circuits on DB unavailability and preserves single structured error (XMATRIX-HUB-JP)", async () => {
  const capacityError = Object.assign(new Error("remaining connection slots are reserved"), { code: "53300" });
  const circuitError = new db.DatabaseCircuitOpenError("shard-0", 1_000);
  const taken = [];
  const load = (dueReaders, takeReader) => loadCommonJsSourceModule(
    new URL("../src/page-briefing.ts", import.meta.url),
    (name) => ({
      "@xmatrix/db": { ...db, dueBriefingReaders: dueReaders },
      "@xmatrix/protocol": protocol,
      "./page-summary": { pageChangeLines: () => [], summaryPages: () => ({ takeBriefingReader: takeReader, briefingReaderDueAt: async () => {} }) },
      "./postgres-authority-fleet": { createPostgresAuthorityFleet: () => ({ physicalShards: [{ shardId: "shard-0", database: {} }] }) },
      "./text-task-machines": { issueTextTask: async () => {}, textTaskMachines: async function* () {} },
    })[name],
  );

  const m1 = await load(async () => { throw capacityError; }, async () => null);
  await assert.rejects(() => m1.writeDueBriefings({}), (err) => err === capacityError);
  const m2 = await load(
    async () => [{ spaceId: "space-1", userId: "u-1", timeZone: "UTC" }, { spaceId: "space-2", userId: "u-2", timeZone: "UTC" }],
    async ({ spaceId }) => { taken.push(spaceId); throw circuitError; },
  );
  await assert.rejects(() => m2.writeDueBriefings({}), (err) => err === circuitError);
  assert.deepEqual(taken, ["space-1"]);
});

test("page summary instruction, request IDs, line/answer parsing, diff, and bounded UTF-8 input", () => {
  assert.match(PAGE_SUMMARY_INSTRUCTION, /write freely[\s\S]*no fixed template[\s\S]*no category tag or prefix/iu);
  const id = "page-summary:space-1:page-1:42:00000000-0000-4000-8000-000000000001";
  assert.deepEqual(pageSummaryRequest(id), { spaceId: "space-1", pageId: "page-1", revision: 42 });
  for (const bad of ["harness:00000000-0000-4000-8000-000000000001", "page-summary:space-1:page-1:0:x", "page-summary:space-1:page-1:42", `${id}:more`]) assert.equal(pageSummaryRequest(bad), null);
  assert.deepEqual([pageSummaryLine("  「就绪 41/47；\n阻塞」 \n"), pageSummaryLine('"Ready: 41"'), [...pageSummaryLine("字".repeat(500))].length, pageSummaryLine(" \n ")], ["就绪 41/47； 阻塞", "Ready: 41", 240, ""]);
  assert.deepEqual(pageSummaryAnswer("就绪\nshipped: Replay 上了 beta\n"), { line: "就绪", result: { kind: "shipped", text: "Replay 上了 beta" } });
  assert.deepEqual(pageSummaryAnswer("Line 1: Ready: 41\n\nLine 2: Problem：断充"), { line: "Ready: 41", result: { kind: "problem", text: "断充" } });
  assert.deepEqual(pageSummaryAnswer("1. 1.2\n2. number: 2→1").result, { kind: "number", text: "2→1" });
  assert.deepEqual(pageSummaryAnswer("problem: nobody\ndecided: contact"), { line: "problem: nobody", result: { kind: "decided", text: "contact" } });
  assert.equal([...pageSummaryAnswer(`Ready\nfixed: ${"字".repeat(500)}`).result.text].length, 240);
  for (const t of ["Ready\nnone", "Ready\nNone.", "Ready", "Ready\nand more", "Ready\nfixed:  "]) assert.equal(pageSummaryAnswer(t).result, null, t);
  assert.equal(pageSummaryAnswer("Ready\nand more").line, "Ready and more");
  assert.deepEqual([pageSummaryChange("# Plan\n\nOne\n\nTwo\n", "# Plan\n\nOne\n\nThree\n\nFour\n"), pageSummaryChange("", "# Plan\n\nOne\n"), pageSummaryChange("# Plan\n", "# Plan\n")], ["- Two\n+ Three\n+ Four", "+ # Plan\n+ One", ""]);
  assert.ok(pageSummaryChange("", `${"字".repeat(100)}\n`.repeat(1000)).length <= 24_000);
  assert.equal(pageSummaryInput("# Plan\n\nOne\n", "+ One"), "<changed>\n+ One\n</changed>\n\n# Plan\n\nOne\n");
  assert.ok(bytes(pageSummaryInput(`# Plan\n\n${"字".repeat(200_000)}`, "+ 字")) <= 256 * 1024);
  const emojiCut = pageSummaryInput(`${"🚀".repeat(70_000)}\u0000\ud83d`);
  assert.ok(bytes(emojiCut) <= 256 * 1024 && !/\\u0000|\\u[dD][89a-fA-F][0-9a-fA-F]{2}/u.test(JSON.stringify(emojiCut)));
});

test("attachConversationToPage selects path, batches large Spaces, and filters empty/image/summon-only inputs", async () => {
  const sum = (pageId, parentPageId, title, extra = {}) => ({ pageId, parentPageId, title, position: "V", accessMode: "open", headRevision: 1, agentSuggestOnly: false, canEdit: true, updatedAt: "2026-09-26T00:00:00Z", ...extra });
  const fakePages = ({ links = [], tree = [] } = {}) => {
    const linked = [];
    return { linked, spaceOfConversation: async () => ({ spaceId: "space-1" }), links: async () => ({ links }), tree: async () => ({ pages: tree }), link: async (i) => { linked.push(i); return { link: {} }; } };
  };
  const never = async () => { throw new Error("must not be asked"); };

  const p1 = fakePages({ tree: [sum("company", null, "Company"), sum("relay", "company", "Relay"), sum("billing", "company", "Billing")] });
  let asked;
  const r1 = await attachConversationToPage({ env: {}, conversationId: "conv-1", actorUserId: "u1", body: "Relay shard move", pages: p1, evaluate: async (i) => { asked = i; return { answers: { page: { type: "choice", choice: "p1" } } }; } });
  assert.deepEqual([r1.attachedPageId, asked.questions.page.criteria.p1, p1.linked.map((l) => [l.pageId, l.source])], ["relay", "Company › Relay", [["relay", "jev"]]]);

  assert.equal((await attachConversationToPage({ env: {}, conversationId: "c", actorUserId: "u", body: "x", pages: fakePages({ links: [{ pageId: "p" }], tree: [sum("p", null, "P")] }), evaluate: never })).reason, "already_linked");
  assert.equal((await attachConversationToPage({ env: {}, conversationId: "c", actorUserId: "u", body: "x", pages: fakePages(), evaluate: never })).reason, "no_pages");
  for (const choice of ["none", "p9"]) {
    const p = fakePages({ tree: [sum("p", null, "P")] });
    assert.equal((await attachConversationToPage({ env: {}, conversationId: "c", actorUserId: "u", body: "hi", pages: p, evaluate: async () => ({ answers: { page: { type: "choice", choice } } }) })).attachedPageId, null);
    assert.equal(p.linked.length, 0);
  }
  for (const body of ["![img](attachment:1)\n\n@antigravity", "![img](attachment:1)\n\n@antigravity:1 machine:m1 model:x", "@auto machine:m1"]) {
    assert.equal((await attachConversationToPage({ env: {}, conversationId: "c", actorUserId: "u", body, pages: fakePages({ tree: [sum("p2", null, "Design")] }), evaluate: never })).reason, "no_text");
  }

  // >60 pages single-shot & >300 pages batched tournament.
  const tree150 = [sum("root", null, "Root"), ...Array.from({ length: 150 }, (_, i) => sum(`page-${i}`, "root", `Page ${i}`, { updatedAt: `2026-09-26T00:00:${String(i % 60).padStart(2, "0")}Z` }))];
  tree150[140].summary = { text: "Relay shard move\nis stuck", revision: 1, at: "2026-09-26T00:00:00Z" };
  const r150 = await attachConversationToPage({ env: {}, conversationId: "c", actorUserId: "u", body: "shard", pages: fakePages({ tree: tree150 }), evaluate: async (i) => ({ answers: { page: { type: "choice", choice: Object.keys(i.questions.page.criteria).find((k) => i.questions.page.criteria[k].includes("Relay shard move is stuck")) ?? "none" } } }) });
  assert.equal(r150.attachedPageId, "page-139");

  const bigTree = Array.from({ length: 300 }, (_, i) => sum(`page-${i}`, null, `Page ${i}`, { summary: { text: "状态".repeat(200), revision: 1, at: "2026-09-26T00:00:00Z" } }));
  const batchCalls = [];
  const bigRes = await attachConversationToPage({ env: {}, conversationId: "c", actorUserId: "u", body: "hi", pages: fakePages({ tree: bigTree }), evaluate: async (i) => { batchCalls.push(i); assert.ok(bytes(JSON.stringify(i)) < 65_536); return { answers: { page: { type: "choice", choice: Object.keys(i.questions.page.criteria).length - 1 < 10 ? "p1" : "p0" } } }; } });
  assert.ok(batchCalls.length > 2 && bigRes.reason === "attached");

  // Strips images/summons & filters untitled unsummarized pages.
  let cleanAsked;
  const cleanRes = await attachConversationToPage({
    env: {}, conversationId: "conv-2", actorUserId: "u1",
    body: "![img](attachment:1)\n\n普通打字 @antigravity:1 machine:m1 model:m",
    pages: fakePages({ tree: [sum("dirty", null, "![i](xmatrix:page-media/a.png)"), sum("dirty2", null, "![i](xmatrix:page-media/b.png)", { summary: { text: "Header color", revision: 2, at: "2026-12-10T00:00:00Z" } }), sum("wake", null, "Agent 唤醒")] }),
    evaluate: async (i) => { cleanAsked = i; return { answers: { page: { type: "choice", choice: "p1" } } }; },
  });
  assert.deepEqual([cleanAsked.state.message, cleanRes.attachedPageId, Object.keys(cleanAsked.questions.page.criteria).length], ["普通打字", "wake", 3]);
  assert.ok(Object.values(cleanAsked.questions.page.criteria).includes("Untitled — Header color"));
});

test("page change delivery detects sections/mentions/summons, orders targets, and enforces wake policy matrix", () => {
  const analysis = analyzePageEditForDelivery(
    "# Architecture\n\n## Summary\nOverview.\n\n## Tasks\n- Asked @codex",
    "# Architecture\n\n## Summary\nOverview.\n\n## Tasks\n- Asked @codex\n- @antigravity:2 check diff\n- @claude machine:test-box model:sonnet review\n- Ignore `@gemini`",
  );
  assert.deepEqual([analysis.hasContentChange, analysis.changedBlockIds, analysis.addedBroadcastMention, analysis.addedExactMentions, analysis.addedSummons], [true, ["tasks"], false, ["@antigravity:2"], ["@claude machine:test-box model:sonnet"]]);
  const formatted = formatPageEditUpdateBody({ pageId: "page-arch", pageTitle: "Architecture", revision: 7, editorLabel: "Daniel", analysis });
  assert.match(formatted, /Page "Architecture" \(page:page-arch#tasks\) updated to r7 by Daniel[\s\S]*> - @antigravity:2 check diff/u);

  assert.equal(analyzePageEditForDelivery("# D\n\nSame", "# D\n\nSame").hasContentChange, false);
  assert.deepEqual(analyzePageEditForDelivery("A\nB", "A").addedLines, []);
  assert.equal(analyzePageEditForDelivery("# D\n\nX", "# D\n\nX\n\n@all align").addedBroadcastMention, true);
  assert.deepEqual(resolvePageEditTargetConversations(["flow-host", "  ", "flow-host"], ["flow-a", "flow-host", "flow-b"]), ["flow-host", "flow-a", "flow-b"]);

  const resting1 = { id: "f:1", agentName: "codex", channelInstanceId: "1", label: "codex:1", status: "offline", rest: "sleeping", lastSeenAt: "2026-12-08T10:00:00.000Z" };
  const resting2 = { id: "f:2", agentName: "antigravity", channelInstanceId: "2", label: "antigravity:2", status: "offline", rest: "sleeping", lastSeenAt: "2026-12-08T12:00:00.000Z" };
  const live = { id: "f:3", agentName: "claude", channelInstanceId: "3", label: "claude:3", status: "idle", lastSeenAt: "2026-12-08T13:00:00.000Z" };
  assert.deepEqual(selectPageEditRestingWakePlan(analyzePageEditForDelivery("## P\n\nOld", "## P\n\nNew"), [resting2, live]), { mode: "all" });
  assert.deepEqual(selectPageEditRestingWakePlan(analyzePageEditForDelivery("## P\n\nOld", "## P\n\n@codex:1 check"), [resting1, live]), { mode: "targets", instanceIds: ["f:1"] });
  assert.deepEqual(selectPageEditRestingWakePlan(analyzePageEditForDelivery("## P\n\nOld", "## P\n\n@all sync"), [resting1, live]), { mode: "all" });
  assert.deepEqual(selectPageEditRestingWakePlan(analyzePageEditForDelivery("## P\n\nOld", "## P\n\n@gemini review"), [resting2]), { mode: "none" });

  for (const [input, want] of [
    [{ actorKind: "user", hasExplicitSourceFlows: true, isSourceFlow: true, hasExplicitMentionOrBroadcast: false, hasAddedSummons: false }, { wakeLiveUnmentioned: true, allowRestingWake: true, deliverPassiveUpdateToLive: true }],
    [{ actorKind: "user", hasExplicitSourceFlows: true, isSourceFlow: false, hasExplicitMentionOrBroadcast: false, hasAddedSummons: false }, { wakeLiveUnmentioned: false, allowRestingWake: false, deliverPassiveUpdateToLive: true }],
    [{ actorKind: "user", hasExplicitSourceFlows: true, isSourceFlow: false, hasExplicitMentionOrBroadcast: true, hasAddedSummons: false }, { wakeLiveUnmentioned: false, allowRestingWake: true, deliverPassiveUpdateToLive: true }],
    [{ actorKind: "user", hasExplicitSourceFlows: false, isSourceFlow: false, hasExplicitMentionOrBroadcast: false, hasAddedSummons: false }, { wakeLiveUnmentioned: true, allowRestingWake: false, deliverPassiveUpdateToLive: true }],
    [{ actorKind: "agent", hasExplicitSourceFlows: true, isSourceFlow: true, hasExplicitMentionOrBroadcast: false, hasAddedSummons: false }, { wakeLiveUnmentioned: false, allowRestingWake: false, deliverPassiveUpdateToLive: true }],
  ]) assert.deepEqual(pageEditConversationWakePolicy(input), want);
});
