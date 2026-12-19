import assert from "node:assert/strict";
import { test } from "node:test";

import {
  agentInstanceRequiredMessage,
  channelPeerInstances,
  readLaunchContext,
  relativeAge,
  renderLaunchContext,
  renderLinkedPages,
} from "../src/agent-launch-context.ts";

const READ_AT = "2026-09-18T20:28:34Z";

function message(messageId, sequence, label, body, extra = {}) {
  return { messageId, channelId: "c1", sequence, from: { kind: "user", label }, body,
    sentAt: `2026-09-18T20:${String(sequence).padStart(2, "0")}:00Z`, ...extra };
}

test("the transcript reads oldest first, states its zone and when it was read, and leaves out the summon", () => {
  const context = renderLaunchContext({ channelId: "c1", complete: true, readAt: READ_AT, startedForId: "m3",
    messages: [message("m2", 2, "Bob", "second"), message("m1", 1, "Ann", "first"), message("m3", 3, "Ann", "summon text")] });
  assert.ok(context.text.startsWith("Channel history for c1 — all 2 message(s), oldest first."));
  assert.ok(context.text.includes(`Read at ${READ_AT}.`));
  assert.ok(context.text.indexOf("first") < context.text.indexOf("second"));
  assert.ok(context.text.includes("2026-09-18T20:01:00Z (27m ago) #1 Ann [user] [messageId=m1]:\n  first\n"));
  assert.ok(!context.text.includes("summon text"));
  assert.equal(context.startedFor.messageId, "m3");
  assert.equal(context.startedForPrompt, `xMatrix channel c1 #3 messageId=m3 deliveredAt=${READ_AT} from Ann [user]:summon text`);
  assert.equal(context.throughSequence, 3);
  assert.ok(context.text.endsWith("End of channel history."));
});

test("a new conversation whose only message is the summon contributes no transcript", () => {
  const context = renderLaunchContext({ channelId: "c1", complete: true, readAt: READ_AT, startedForId: "m1",
    messages: [message("m1", 1, "Ann", "go")] });
  assert.equal(context.text, undefined);
  assert.equal(context.throughSequence, 1);
});

test("a reply names its parent, activity folds to one line, a recall hides its body, files say how to open", () => {
  const context = renderLaunchContext({ channelId: "c1", complete: true, readAt: READ_AT, messages: [
    message("m1", 1, "Ann", "question"),
    message("m2", 2, "Bob", "answer", { replyToMessageId: "m1" }),
    message("m3", 3, "claude", "↗ Opened", { from: { kind: "agent", label: "claude" }, metadata: {
      xmatrixProvenance: "activity",
      xmatrixActivity: { kind: "pull_request", url: "https://github.com/o/r/pull/7", repository: "o/r", number: 7 } } }),
    message("m4", 4, "Ann", "secret", { recalledAt: "2026-09-18T20:05:00Z" }),
    message("m5", 5, "Ann", "", { attachments: [{ id: "a", kind: "image", name: "shot.png", mimeType: "image/png", size: 12 }] }),
    message("m6", 6, "grok", "✓ Run e2e\n· → Open PR", { from: { kind: "agent", label: "grok" }, metadata: {
      xmatrixProvenance: "activity", xmatrixActivity: { kind: "plan", completed: ["Run e2e"], steps: [] } } }),
  ] });
  assert.ok(context.text.includes("[messageId=m2] [replyToMessageId=m1]:\n  answer"));
  assert.ok(context.text.includes("claude [agent] [messageId=m3]: ▸ ↗ Opened pull request o/r#7\n"));
  assert.ok(context.text.includes("[messageId=m4]:\n  (recalled)\n"));
  // A retired plan entry still folds, as the line the Hub stored.
  assert.ok(context.text.includes("grok [agent] [messageId=m6]: ▸ ✓ Run e2e · → Open PR\n"));
  assert.ok(!context.text.includes("secret"));
  assert.ok(context.text.includes("[attachment] shot.png (image/png, 12 bytes) — run `xmatrix channel history c1`"));
});

test("work activity entries are skipped in Agent launch history while still advancing throughSequence", () => {
  const context = renderLaunchContext({ channelId: "c1", complete: true, readAt: READ_AT, messages: [
    message("m1", 1, "Ann", "check tests"),
    message("w1", 2, "claude", "Worked for 12s · 2 actions", { from: { kind: "agent", label: "claude" }, metadata: {
      xmatrixProvenance: "activity",
      xmatrixActivity: { kind: "work", startedAt: "2026-09-18T20:01:00Z", endedAt: "2026-09-18T20:01:12Z",
        steps: [{ tool: "Read", detail: "src/index.ts", at: "2026-09-18T20:01:03Z" }] } } }),
  ] });
  assert.equal(context.throughSequence, 2);
  assert.ok(context.text.startsWith("Channel history for c1 — all 1 message(s), oldest first."));
  assert.ok(!context.text.includes("Worked for 12s"));
  assert.ok(!context.text.includes("[messageId=w1]"));
});

test("a launch transcript carries the Chrome page metadata of earlier side-panel messages", () => {
  const question = message("m1", 1, "Daniel", "who is this?", {
    metadata: { browserPage: { title: "Profile  Page", href: "https://example.test/profile" } },
  });
  const recalled = message("m2", 2, "Daniel", "hidden", {
    recalledAt: "2026-09-18T20:03:00Z",
    metadata: { browserPage: { title: "Secret", href: "https://example.test/secret" } },
  });
  const summon = message("xmatrix-summon:m1", 3, "xMatrix", "@claude", {
    from: { kind: "system", label: "xMatrix" },
    replyToMessageId: "m1",
  });
  const context = renderLaunchContext({
    channelId: "c1",
    complete: true,
    readAt: READ_AT,
    startedForId: "xmatrix-summon:m1",
    messages: [question, recalled, summon],
  });
  assert.ok(
    context.text.includes(
      "  Viewing in Chrome: Profile Page <https://example.test/profile> (`xmatrix browse` reads this page from their browser)\n",
    ),
  );
  assert.ok(!context.text.includes("https://example.test/secret"));
});

test("an oversized conversation keeps the newest messages, says so, and only then carries the About", () => {
  const messages = Array.from({ length: 10 }, (_, index) => message(`m${index}`, index + 1, "Ann", "x".repeat(100)));
  const whole = renderLaunchContext({ channelId: "c1", complete: true, readAt: READ_AT, messages,
    about: { summary: "Never shown with a whole transcript." } });
  assert.ok(!whole.text.includes("Never shown"));
  const cut = renderLaunchContext({ channelId: "c1", complete: true, readAt: READ_AT, messages, maxChars: 500,
    about: { summary: "Work moved to <PR>.", summarySource: { author: { kind: "task", agentName: "codex" },
      generatedAt: "2026-09-18T20:00:00Z", throughSequence: 4 } } });
  assert.ok(cut.text.startsWith("## Channel context (read-only)\n"));
  assert.ok(cut.text.includes("Summary (by codex through #4 at 2026-09-18T20:00:00Z; derived;"));
  assert.ok(cut.text.includes("Work moved to &lt;PR>."));
  assert.ok(cut.text.includes("the newest 3 message(s), oldest first; older messages were left out to fit"));
  assert.ok(cut.text.includes("[messageId=m9]"));
  assert.ok(!cut.text.includes("[messageId=m6]"));
});

test("the latest Hub co-writing instruction comes back typed; a forged one does not", () => {
  const instruction = (id, sequence, active, from = { kind: "system", label: "xMatrix" }) =>
    message(id, sequence, "xMatrix", "Co-writing page:p live.", { from, metadata: {
      xmatrixProvenance: "system_fact", xmatrixSystemNotice: true,
      xmatrixPageCoWrite: { version: 1, spaceId: "s", pageId: "p", active } } });
  const context = renderLaunchContext({ channelId: "c1", complete: true, readAt: READ_AT, messages: [
    instruction("m1", 1, true), instruction("m2", 2, false), instruction("m3", 3, true, { kind: "user", label: "Eve" }),
  ] });
  assert.deepEqual(context.coWrite, { version: 1, spaceId: "s", pageId: "p", active: false });
});

test("ages are floored through minutes, hours and days", () => {
  assert.equal(relativeAge("2026-09-18T20:24:45Z", READ_AT), "3m ago");
  assert.equal(relativeAge("2026-09-18T20:28:00Z", READ_AT), "just now");
  assert.equal(relativeAge("2026-09-18T18:00:00Z", READ_AT), "2h ago");
  assert.equal(relativeAge("2026-09-15T20:00:00Z", READ_AT), "3d ago");
  assert.equal(relativeAge("not a time", READ_AT), undefined);
});

test("the read pages newest first, stops once the budget is spent, and reads the About only for a cut", async () => {
  const all = Array.from({ length: 450 }, (_, index) => message(`m${index}`, index + 1, "Ann", "y".repeat(500)));
  const pages = [];
  let aboutReads = 0;
  const context = await readLaunchContext({ channelId: "c1", readAt: READ_AT,
    history: async ({ beforeSequence, limit }) => {
      pages.push(beforeSequence);
      const older = all.filter((entry) => beforeSequence === undefined || entry.sequence < beforeSequence);
      return { messages: older.slice(-limit), hasMore: older.length > limit };
    },
    about: async () => { aboutReads++; return { summary: "About." }; } });
  assert.deepEqual(pages, [undefined]);
  assert.equal(aboutReads, 1);
  assert.ok(context.text.includes("Summary (derived;"));
  assert.ok(!("cut" in context));

  aboutReads = 0;
  const small = await readLaunchContext({ channelId: "c1", readAt: READ_AT,
    history: async () => ({ messages: all.slice(0, 3), hasMore: false }),
    about: async () => { aboutReads++; return null; } });
  assert.equal(aboutReads, 0);
  assert.ok(small.text.includes("all 3 message(s)"));
});

test("a schedule's new conversation starts with its linked page, whole, ahead of the line it runs", async () => {
  const context = await readLaunchContext({ channelId: "c1", readAt: READ_AT, startedForId: "m1",
    history: async () => ({ messages: [message("m1", 1, "Ann", "@auto remind me to check out")], hasMore: false }),
    about: async () => null,
    pages: async () => ({ pages: [{ pageId: "p1", title: "Bali stay", headRevision: 208,
      body: "# Bali stay\n\n## Lodging\nEscotel, check out 11-06 12:00\n- [ ] @auto remind me to check out ⏳ 2026-11-06 10:00 +08:00\n" }] }) });
  assert.ok(context.text.startsWith("## Pages linked to this conversation (read at launch)\n"));
  assert.ok(context.text.includes("### Bali stay (page p1 · r208)\n\n# Bali stay\n\n## Lodging\nEscotel, check out 11-06 12:00\n"));
  assert.ok(context.text.includes("End of page p1."));
  assert.ok(!context.text.includes("Channel history"));
  assert.equal(context.startedFor.messageId, "m1");

  const failed = await readLaunchContext({ channelId: "c1", readAt: READ_AT, startedForId: "m1",
    history: async () => ({ messages: [message("m1", 1, "Ann", "go")], hasMore: false }),
    about: async () => null, pages: async () => { throw new Error("pages down"); } });
  assert.equal(failed.text, undefined);
});

test("a page that does not fit whole is named with its read, never cut", () => {
  const text = renderLinkedPages([
    { pageId: "p1", title: "Small", headRevision: 1, body: "short" },
    { pageId: "p2", title: "Huge", headRevision: 2, body: "z".repeat(500) },
  ], 300);
  assert.ok(text.includes("### Small (page p1 · r1)"));
  assert.ok(!text.includes("zzz"));
  assert.ok(text.includes("- Huge: `xmatrix page read p2`"));
  assert.equal(renderLinkedPages([]), undefined);
});

test("a page only read from the conversation is named with its line, not carried whole", async () => {
  const pages = [
    { pageId: "p1", title: "Plan", headRevision: 4, body: "# Plan\n\nthe plan\n" },
    { pageId: "p2", title: "Competitors", headRevision: 9, body: "# Competitors\n\nlong research\n",
      summary: { text: "Ten rivals\ncompared", revision: 9, at: READ_AT } },
  ];
  const text = renderLinkedPages(pages, undefined, new Set(["p2"]));
  assert.ok(text.includes("### Plan (page p1 · r4)"));
  assert.ok(!text.includes("long research"));
  assert.ok(text.includes("Read earlier in this conversation, not carried here"));
  assert.ok(text.includes("- Competitors: Ten rivals compared — `xmatrix page read p2`"));

  const onlyRead = renderLinkedPages([pages[1]], undefined, new Set(["p2"]));
  assert.ok(!onlyRead.includes("Each is whole"));
  assert.ok(onlyRead.includes("`xmatrix page read p2`"));

  const context = await readLaunchContext({ channelId: "c1", readAt: READ_AT, startedForId: "m1",
    history: async () => ({ messages: [message("m1", 1, "Ann", "go")], hasMore: false }),
    about: async () => null, pages: async () => ({ pages, readOnlyPageIds: ["p2"] }) });
  assert.ok(context.text.includes("the plan"));
  assert.ok(!context.text.includes("long research"));
});

test("launch context names only addressable Instances in the Channel and 400 hints never point at unrelated Agents", async () => {
  const peerRecord = (ordinal, agentName, harness, overrides = {}) => ({
    id: `c1:${ordinal}`,
    channelId: "c1",
    channelInstanceId: String(ordinal),
    agentName,
    label: agentName,
    status: "online",
    connectedAt: READ_AT,
    lastSeenAt: READ_AT,
    registration: { ownerUserId: "u1", machineId: "m1", harness },
    revision: { version: 1, sequence: 0 },
    ...overrides,
  });
  const peers = channelPeerInstances([
    peerRecord(1, "codex", "codex"),
    peerRecord(3, "claude", "claude", { status: "offline", rest: "sleeping" }),
    peerRecord(2, "cursor", "cursor", { status: "offline", rest: "waking" }),
    peerRecord(5, "gemini", "gemini", { status: "offline", rest: "interrupted" }),
    peerRecord(4, "stopped", "gemini", { status: "offline" }),
    peerRecord(6, "stopped-rest", "cursor", { status: "offline", rest: "stopped" }),
    peerRecord(7, "broken", "claude", { status: "offline", rest: "wake_failed" }),
  ], "c1:1");
  assert.deepEqual(peers.map((peer) => [peer.address, peer.state]), [
    ["@cursor:2", "waking"],
    ["@claude:3", "sleeping"],
    ["@gemini:5", "interrupted"],
  ]);

  const context = await readLaunchContext({
    channelId: "c1",
    readAt: READ_AT,
    startedForId: "m1",
    history: async () => ({ messages: [message("m1", 1, "Ann", "@codex @cursor collaborate")], hasMore: false }),
    about: async () => null,
    peers: async () => peers,
  });
  assert.ok(context.text.startsWith("## Other Agents in this Channel (read at launch)\n"));
  assert.ok(context.text.includes("- `@cursor:2` (cursor, waking)"));
  assert.ok(context.text.includes("- `@claude:3` (claude, sleeping)"));
  assert.ok(context.text.includes("- `@gemini:5` (gemini, interrupted)"));
  assert.ok(!context.text.includes("@codex:1"));
  assert.ok(!context.text.includes("@stopped:4"));
  assert.ok(!context.text.includes("@stopped-rest:6"));
  assert.ok(!context.text.includes("@broken:7"));

  assert.equal(
    agentInstanceRequiredMessage([{ text: "@cursor" }], peers),
    "Agent mentions require an Instance number (use @<agent>:<instance>), or --launch to start a new Agent. Already in this Channel: @cursor:2. Nothing was sent.",
  );
  assert.equal(
    agentInstanceRequiredMessage([{ text: "@codex" }], peers),
    "Agent mentions require an Instance number (use @<agent>:<instance>), or --launch to start an Agent. No @codex Instance is in this Channel. Nothing was sent.",
  );
  assert.equal(
    agentInstanceRequiredMessage([{ text: "@auto" }], peers),
    "Agent mentions require an Instance number (use @<agent>:<instance>), or --launch to start a new Agent. Already in this Channel: @cursor:2, @claude:3, @gemini:5. Nothing was sent.",
  );
  assert.equal(
    agentInstanceRequiredMessage([{ text: "@auto" }], []),
    "Agent mentions require an Instance number (use @<agent>:<instance>), or --launch to start an Agent. Nothing was sent.",
  );
});

test("launch context carries contentRevision, snapshotAt, snapshotFromSequence, and non-v1 editedVersions", async () => {
  const m1 = message("m1", 1, "Daniel", "1. **OpenNext **", { entityVersion: 1 });
  const m2 = message("m2", 2, "Daniel", "already revised", { entityVersion: 3, editedAt: READ_AT });
  const summon = message("xmatrix-summon:m1", 3, "xMatrix", "@antigravity", {
    from: { kind: "system", label: "xMatrix" },
    entityVersion: 1,
  });
  const context = await readLaunchContext({
    channelId: "c1",
    readAt: READ_AT,
    startedForId: "xmatrix-summon:m1",
    history: async () => ({ messages: [m1, m2, summon], hasMore: false, contentRevision: 5 }),
    about: async () => null,
  });
  assert.equal(context.throughSequence, 3);
  assert.equal(context.contentRevision, 5);
  assert.equal(context.snapshotFromSequence, 1);
  assert.ok(typeof context.snapshotAt === "string" && Number.isFinite(Date.parse(context.snapshotAt)));
  assert.deepEqual(context.editedVersions, { m2: 3 });
});

test("a restart can place a changed passage older than the launch transcript without moving its watermark", async () => {
  const source = message("early", 1, "Ana", "Changed", { entityVersion: 3, parentMessageId: "root" });
  const context = await readLaunchContext({
    channelId: "c1", startedForId: "early", readAt: READ_AT,
    history: async () => ({ messages: [message("later", 320, "Bob", "X".repeat(200_000))], hasMore: true }),
    about: async () => null,
    documentWindow: async id => id === "early" ? [source, message("adjacent", 2, "Bo", "Existing passage")] : [],
  });
  assert.equal(context.throughSequence, 320);
  assert.equal(context.snapshotFromSequence, 320);
  assert.equal(context.startedFor.messageId, "early");
  assert.match(context.startedForPrompt, /Existing passage/);
  assert.match(context.startedForPrompt, /after:early/);
  assert.doesNotMatch(context.startedForPrompt, /under:early/);
});

test("launching on a new inline comment reply loads its document window and guides main-body placement", async () => {
  const target = message("b10", 10, "Agent", "金标 + 矩阵号高信息量回复");
  const root = message("c11", 11, "Daniel", "```comment\ntarget: b10\nquote: 金标 + 矩阵号高信息量回复\n```\n值得展开", {
    parentMessageId: "b10",
    entityVersion: 1,
  });
  const reply = message("r12", 12, "Daniel", "给我找几个例子？", {
    parentMessageId: "b10",
    afterMessageId: "c11",
    entityVersion: 1,
  });
  let requestedWindowId = null;
  const context = await readLaunchContext({
    channelId: "c1",
    startedForId: "r12",
    readAt: READ_AT,
    history: async () => ({ messages: [target, root, reply], hasMore: false }),
    about: async () => null,
    documentWindow: async (id) => {
      requestedWindowId = id;
      return [target, root, reply];
    },
  });
  assert.equal(requestedWindowId, "r12");
  assert.match(context.startedForPrompt, /a reply in inline comment #11 \(c11\) on block #10 \(b10\)/u);
  assert.match(context.startedForPrompt, /⟦doc patch:b10⟧/u);
  assert.match(context.startedForPrompt, /⟦doc comment resolve:c11⟧/u);
  assert.match(context.startedForPrompt, /use your own judgment on whether to resolve this comment/u);
  assert.doesNotMatch(context.startedForPrompt, /For new material here use `⟦doc after:r12⟧`/u);
});
