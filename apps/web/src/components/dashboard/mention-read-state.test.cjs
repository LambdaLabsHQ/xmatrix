const { FIXTURE_AGENT_REGISTRATION, decodeChannelSnapshot } = require("./channel-presence-test-fixture.cjs");
const assert = require("node:assert/strict");
const test = require("node:test");
require("./typescript-require.cjs").installTypeScriptRequire();

const {
  applyMemberReadEvent,
  buildMentionReadIndex,
  busyMentionInstances,
  composerMentionSpans,
  machineOfflineMentionSubjects,
  mentionChipLabel,
  mentionInterruptMatches,
  mentionReadResolution,
  splitMentionSegments,
  withMemberReadSequence,
  withInvocationMentionTargets,
  withWrittenInvocationTargets,
} = require("./mention-read-state.ts");
const { sameValue } = require("../../lib/same-value.ts");

const CANDIDATES = [
  {
    id: "user:u-yiming",
    name: "Yiming Hu",
    handle: "yiming-hu",
    kind: "user",
    status: "online",
    face: { kind: "user", id: "u-yiming", name: "Yiming Hu" },
  },
  // Same display-name token as the member above, different person. Indexing
  // display names made `@Yiming` a coin flip between the two.
  { id: "user:u-legend", name: "Yiming", handle: "legend", kind: "user", status: "online" },
  { id: "profile-codex", name: "codex", kind: "agent", status: "offline", mention: "codex" },
  { id: "profile-codex-mba", name: "codex-mba", kind: "agent", status: "offline", mention: "codex-mba" },
  { id: "app:slack", name: "Slack", kind: "app", status: "online", appId: "slack" },
];

const INDEX = buildMentionReadIndex(CANDIDATES);
const TARGET = { subjectId: "user:u-yiming", kind: "user", label: "Yiming Hu" };

function mentions(text, index = INDEX) {
  return splitMentionSegments(text, index)
    .filter((segment) => segment.kind === "mention")
    .map((segment) => ({ text: segment.text, subjectId: segment.target.subjectId }));
}

function agentPresence(instances, extra = {}) {
  return { registration: FIXTURE_AGENT_REGISTRATION, kind: "agent", instances, ...extra };
}

function presenceInstance(id, status, extra = {}) {
  return {
    id,
    status,
    label: id,
    connectedAt: "2026-10-01T02:00:00Z",
    lastSeenAt: "2026-10-01T02:30:00Z",
    ...extra,
  };
}

function readState(extra = {}) {
  return mentionReadResolution({ target: TARGET, ...extra });
}

test("a mention of an Agent whose machine is unreachable is marked as such", () => {
  const subjects = machineOfflineMentionSubjects(decodeChannelSnapshot({
    id: "channel",
    memberPresence: {
      "agent:claude": agentPresence([presenceInstance("i-1", "offline", { offlineReason: "machine_offline" })]),
      // Another Instance still reads, so the Agent itself is reachable.
      "agent:codex": agentPresence([
        presenceInstance("i-2", "offline", { offlineReason: "machine_offline" }),
        presenceInstance("i-3", "idle"),
      ]),
      "agent:grok": agentPresence([presenceInstance("i-4", "idle")]),
      "user:u-1": { kind: "user", status: "offline" },
    },
  }));
  assert.deepEqual([...subjects].sort(), ["agent:i-1", "agent:i-1:i-1", "agent:i-2", "agent:i-2:i-2"]);
  assert.equal(machineOfflineMentionSubjects(undefined).size, 0);
});

test("composerMentionSpans highlights bound :N declarations with conditions as summons while keeping plain mentions ordinary", () => {
  const boundWithCond = composerMentionSpans("@antigravity:2 machine:srv model:gemini-3-pro", INDEX);
  assert.equal(boundWithCond.length, 1);
  assert.equal(boundWithCond[0].kind, "summon");
  assert.equal(boundWithCond[0].start, 0);

  const bareMention = composerMentionSpans("@codex:2 看下这里", INDEX);
  assert.equal(bareMention.some((span) => span.kind === "summon"), false);
});

test("mention segmentation resolves handles, longest names, CJK boundaries, summon tails, and rejects non-members", () => {
  for (const [text, expected] of [
    ["@yiming-hu please look", [{ text: "@yiming-hu", subjectId: "user:u-yiming" }]],
    ["@Yiming Hu please look", [{ text: "@Yiming Hu", subjectId: "user:u-yiming" }]],
    ["@Yiming please look", [{ text: "@Yiming", subjectId: "user:u-legend" }]],
    // The Hub recorded attention for this and the client rendered nothing, so a
    // reader was notified about a mention they could not see in the message.
    ["@codex的输出有问题", [{ text: "@codex", subjectId: "agent:profile-codex" }]],
    ["ping @codex-mba now", [{ text: "@codex-mba", subjectId: "agent:profile-codex-mba" }]],
    ["@codex:new:LambdaLabsHQ/xmatrix go", [{ text: "@codex:new:LambdaLabsHQ/xmatrix", subjectId: "agent:profile-codex" }]],
    ["（@codex 看下）", [{ text: "@codex", subjectId: "agent:profile-codex" }]],
    ["mail someone@example.com and @nobody", []],
    ["@Slack:send hello", []],
  ]) {
    assert.deepEqual(mentions(text), expected, text);
  }
  const cjkIndex = buildMentionReadIndex([{ id: "user:cn", name: "王力", kind: "user" }]);
  assert.equal(splitMentionSegments("＠王力 请看", cjkIndex)[0].target.subjectId, "user:cn");
  assert.deepEqual(splitMentionSegments("nothing here", INDEX), [{ kind: "text", text: "nothing here" }]);
});

test("ambiguous names stay plain text without falling back to a shorter name", () => {
  const candidates = [
    { id: "user:1", name: "Yiming Hu", handle: "one", kind: "user" },
    { id: "user:2", name: "Yiming Hu", handle: "two", kind: "user" },
    { id: "user:3", name: "Yiming", kind: "user" },
  ];
  for (const entries of [candidates, [...candidates].reverse()]) {
    const index = buildMentionReadIndex(entries);
    assert.deepEqual(splitMentionSegments("@Yiming Hu hello", index), [{ kind: "text", text: "@Yiming Hu hello" }]);
    assert.equal(splitMentionSegments("@one hello", index)[0].target.subjectId, "user:1");
  }
  const collision = buildMentionReadIndex([
    { id: "user:1", name: "codex", kind: "user" },
    { id: "agent:1", name: "codex", kind: "agent" },
  ]);
  assert.equal(collision.byToken.has("codex"), false);
});

test("draft mention spans flag busy addressed instances and broadcasts as interrupting, not idle or commands", () => {
  const busy = [{ id: "ch:1", agentName: "codex", channelInstanceId: "1" }];
  const index = buildMentionReadIndex([
    { id: "ch:1", name: "codex", kind: "agent", status: "busy", mention: "codex" },
  ]);
  for (const [text, expected, message] of [
    ["@codex:1 pause", true],
    ["@codex:2 pause", undefined],
    ["@codex fix it", undefined, "a summon starts a new Agent"],
    ["@codex:1:stop", undefined, "stop uses its own control path"],
    ["@codex:1:handoff:@ and then stop", true, "one abandoned before its successor addresses the Instance as written"],
    ["@codex:1 /model gpt-5", undefined],
    ["@all stop", true],
  ]) {
    assert.equal(composerMentionSpans(text, index, undefined, busy)[0]?.interrupt, expected, message ?? text);
  }
  // A handoff says nothing of interrupting, written whole or still being written as the Hand off button fills it.
  for (const handoff of ["@codex:1:handoff:@claude continue", "@codex:1:handoff:@", "@codex:1:handoff:", "@codex:1:handoff:@cl"]) {
    assert.ok(composerMentionSpans(handoff, index, undefined, busy).every((span) => !span.interrupt), handoff);
  }
  assert.equal(composerMentionSpans("@all stop", index, undefined, []).length, 0);

  const channel = decodeChannelSnapshot({
    id: "ch",
    memberPresence: {
      "ch:1": agentPresence([presenceInstance("ch:1", "busy", { channelInstanceId: "1", label: "codex:1" })], { label: "codex" }),
      "ch:2": agentPresence([presenceInstance("ch:2", "idle", { channelInstanceId: "2", label: "codex:2" })], { label: "codex" }),
    },
  });
  assert.deepEqual(busyMentionInstances(channel), busy);
  assert.deepEqual(busyMentionInstances(channel, "none"), []);
});

test("recorded interrupt facts match only the addressed Instance chip, never a sibling ordinal or human", () => {
  const interrupts = [{ instanceId: "ch:1", agentName: "codex", channelInstanceId: "1", at: "2026-11-27T16:00:00Z" }];
  assert.equal(mentionInterruptMatches("@codex:1", { subjectId: "agent:ch:1", kind: "agent" }, interrupts).length, 1);
  assert.equal(mentionInterruptMatches("@codex:2", { subjectId: "agent:ch:1", kind: "agent" }, interrupts).length, 0);
  assert.equal(mentionInterruptMatches("@codex:1", { subjectId: "user:u-1", kind: "user" }, interrupts).length, 0);
});

test("mention chip labels swap resolving handles to display names while preserving command tails", () => {
  // The point of carrying both fields: `@eevee` is unique, "Legend Wang" is
  // recognisable. Rendering the raw token made every mention unreadable.
  const [segment] = splitMentionSegments("@yiming-hu please look", INDEX).filter((s) => s.kind === "mention");
  assert.equal(mentionChipLabel(segment.text, segment.target.label, segment.token), "Yiming Hu");

  // The tail is syntax, not identity, so it stays exactly as written; never rewrite a prefix that did not resolve.
  for (const [args, expected] of [
    [["@codex:3:reborn", "codex", "codex"], "codex:3:reborn"],
    [["@yiming-hu:new:LambdaLabsHQ/xmatrix", "Yiming Hu", "yiming-hu"], "Yiming Hu:new:LambdaLabsHQ/xmatrix"],
    [["@someone-else", "Yiming Hu"], "someone-else"],
    [["@someone-else", "Yiming Hu", "yiming-hu"], "someone-else"],
    [["@codex:new:LambdaLabsHQ/xmatrix", "codex"], "codex:new:LambdaLabsHQ/xmatrix"],
    [["@codex:3:reborn", "codex"], "codex:3:reborn"],
    [["@codex:3:handoff:@grok-windows", "codex"], "codex:3:handoff:@grok-windows"],
  ]) {
    assert.equal(mentionChipLabel(...args), expected, args[0]);
  }
});

test("mention read resolution combines derived cursors and authoritative server statuses", () => {
  assert.equal(readState({ messageSequence: 12, memberReadSequences: { "user:u-yiming": 12 } }).state, "read");
  assert.equal(readState({ messageSequence: 12, memberReadSequences: { "user:u-yiming": 11 } }).state, "unread");
  assert.equal(readState({ messageSequence: 3, memberReadSequences: {} }).state, "unread");
  assert.equal(readState({ messageSequence: 3 }).state, "unknown");
  assert.equal(readState({ memberReadSequences: { "user:u-yiming": 9 } }).state, "unknown");

  const serverRead = readState({
    messageSequence: 12,
    memberReadSequences: { "user:u-yiming": 1 },
    serverStatuses: [{
      targetId: "u-yiming",
      targetKind: "user",
      label: "Yiming Hu",
      status: "read",
      readAt: "2026-08-05T02:00:00.000Z",
    }],
  });
  assert.equal(serverRead.state, "read");
  assert.equal(serverRead.readAt, "2026-08-05T02:00:00.000Z");

  assert.equal(readState({
    messageSequence: 12,
    memberReadSequences: { "user:u-yiming": 20 },
    serverStatuses: [{ targetId: "user:u-yiming", targetKind: "user", label: "Yiming Hu", status: "unknown" }],
  }).state, "read");
});

test("member cursors only advance and live read events are scoped and fail closed when malformed", () => {
  const channel = { id: "c-1", memberReadSequences: { "user:u-yiming": 20 } };
  assert.equal(withMemberReadSequence(channel, "user:u-yiming", 12), channel);
  assert.deepEqual(withMemberReadSequence(channel, "user:u-yiming", 21).memberReadSequences, { "user:u-yiming": 21 });

  const channels = [
    { id: "c-1", memberReadSequences: {} },
    { id: "c-2", memberReadSequences: {} },
  ];
  const next = applyMemberReadEvent(channels, {
    channelId: "c-1",
    metadata: { subjectId: "user:u-yiming", readSequence: 7 },
  });
  assert.deepEqual(next[0].memberReadSequences, { "user:u-yiming": 7 });
  assert.equal(next[1], channels[1]);

  assert.equal(applyMemberReadEvent(channels, { channelId: "c-1", metadata: {} })[0], channels[0]);
  assert.equal(applyMemberReadEvent(channels, { metadata: { subjectId: "user:u-yiming", readSequence: 4 } })[0], channels[0]);
});

test("pending launches resolve before an Agent joins, including opaque and exact addresses", () => {
  const opaque = withInvocationMentionTargets(buildMentionReadIndex([]), [{
    instanceId: "agent:pending",
    targetName: "Codex",
    sourceMention: "@profile-id:new:owner/repo",
  }]);
  const opaqueSeg = splitMentionSegments("@profile-id:new:owner/repo", opaque)[0];
  assert.equal(opaqueSeg.target.subjectId, "agent:pending");
  assert.equal(opaqueSeg.token, "profile-id");

  const id = "agent:3633dad6-8f5a-4390-98c1-60a95f541f61:9ad8182b";
  const sourceMention = `@${id}:once:LambdaLabsHQ/xmatrix`;
  for (const index of [
    withInvocationMentionTargets(buildMentionReadIndex([]), [{ instanceId: id, targetName: "codex", sourceMention }]),
    buildMentionReadIndex([{ id, name: "codex", mention: "codex", kind: "agent" }]),
  ]) {
    const segment = splitMentionSegments(sourceMention, index)[0];
    assert.equal(segment.target.subjectId, id);
    assert.equal(segment.token, id);
    assert.equal(mentionChipLabel(segment.text, segment.target.label, segment.token), "codex:once:LambdaLabsHQ/xmatrix");
    assert.deepEqual(
      splitMentionSegments("@agent:another-owner:other:once:owner/repo", index),
      [{ kind: "text", text: "@agent:another-owner:other:once:owner/repo" }],
    );
  }
});

test("exact addresses survive launch conflicts and only read their own Instance cursor", () => {
  const instances = ["1", "3"].map(n => presenceInstance("ch:" + n, "idle", {
    agentName: "antigravity", channelInstanceId: n, registration: FIXTURE_AGENT_REGISTRATION,
  }));
  const presence = { instances: new Map(instances.map(record => [record.id, record])) };
  const launches = instances.map(record => ({
    instanceId: record.id, targetName: record.agentName, sourceMention: "@antigravity",
  }));
  const directory = buildMentionReadIndex([], presence);
  const index = withInvocationMentionTargets(directory, launches);
  const single = withInvocationMentionTargets(directory, launches.slice(0, 1));
  const missing = "@antigravity:99";
  const [unknown] = splitMentionSegments(missing, withWrittenInvocationTargets(single, missing));
  assert.equal(unknown.target.unresolved, true);
  assert.equal(readState({ target: unknown.target, messageSequence: 5,
    memberReadSequences: { "agent:ch:1": 7 } }).state, "unknown");
  assert.deepEqual(mentions("@antigravity @antigravity:1 ＠Antigravity:3 @antigravity:33", index), [
    { text: "@antigravity:1", subjectId: "agent:ch:1" },
    { text: "＠Antigravity:3", subjectId: "agent:ch:3" },
  ]);
  const [third] = splitMentionSegments("@antigravity:3:stop", index);
  assert.equal(mentionChipLabel(third.text, third.target.label, third.token), "antigravity:3:stop");
  assert.equal(readState({ target: third.target, messageSequence: 5,
    memberReadSequences: { "agent:ch:1": 7, "agent:ch:3": 2 } }).state, "unread");
  assert.equal(composerMentionSpans("@antigravity:3", index)[0].face.id, "ch:3");
});

test("same-name pending summons retain distinct addresses and resolve only unambiguous harness launches", () => {
  const launches = ["agent:owner:a", "agent:owner:b"].map((instanceId) => ({
    instanceId,
    targetName: "codex",
    sourceMention: `@${instanceId}:once:owner/repo`,
  }));
  const exactIndex = withInvocationMentionTargets(buildMentionReadIndex([]), launches);
  for (const launch of launches) {
    const segment = splitMentionSegments(launch.sourceMention, exactIndex)[0];
    assert.equal(segment.target.subjectId, launch.instanceId);
    assert.equal(segment.token, launch.instanceId);
  }
  assert.equal(exactIndex.byToken.has("agent"), false);
  assert.deepEqual(splitMentionSegments("@codex:once:owner/repo", exactIndex), [{ kind: "text", text: "@codex:once:owner/repo" }]);

  const membership = buildMentionReadIndex([
    { id: "agent:owner:a", name: "codex", mention: "codex", kind: "agent" },
    { id: "agent:owner:b", name: "codex", mention: "codex", kind: "agent" },
  ]);
  assert.equal(membership.byToken.has("codex"), false);
  assert.deepEqual(
    splitMentionSegments("@codex:new:LambdaLabsHQ/xmatrix", membership),
    [{ kind: "text", text: "@codex:new:LambdaLabsHQ/xmatrix" }],
  );
  const uniqueLaunch = withInvocationMentionTargets(membership, [{
    instanceId: "agent:owner:b",
    targetName: "codex",
    sourceMention: "@codex:new:LambdaLabsHQ/xmatrix",
  }]);
  const segment = splitMentionSegments("@codex:new:LambdaLabsHQ/xmatrix", uniqueLaunch)[0];
  assert.equal(segment.kind, "mention");
  assert.equal(segment.target.subjectId, "agent:owner:b");
  assert.equal(segment.token, "codex");

  const ambiguousLaunch = withInvocationMentionTargets(buildMentionReadIndex([]), [
    { instanceId: "agent:owner:a", targetName: "codex", sourceMention: "@codex:new:one/repo" },
    { instanceId: "agent:owner:b", targetName: "codex", sourceMention: "@codex:new:two/repo" },
  ]);
  assert.deepEqual(
    splitMentionSegments("@codex:new:one/repo", ambiguousLaunch),
    [{ kind: "text", text: "@codex:new:one/repo" }],
  );
});

test("written harness fallback chips only unresolved bare shouts without borrowing read cursors", () => {
  // `@codex` is a harness capability shout, not a unique member, so membership
  // may leave it ambiguous and the routed launch query is asynchronous. The
  // written shout keeps the `@` highlight as an unresolved Agent target until
  // the launch can name it.
  const shoutIndex = withWrittenInvocationTargets(buildMentionReadIndex([]), "@codex run the suite");
  const shout = splitMentionSegments("@codex run the suite", shoutIndex)[0];
  assert.equal(shout.kind, "mention");
  assert.equal(shout.token, "codex");
  assert.equal(shout.target.unresolved, true);

  const resolve = (text) => splitMentionSegments(text, withWrittenInvocationTargets(buildMentionReadIndex([]), text));
  assert.deepEqual(resolve("@alice hello"), [{ kind: "text", text: "@alice hello" }]);
  assert.equal(resolve("@codex:1 status")[0].kind, "text");
  assert.equal(resolve("@codex:1:reborn now")[0].kind, "text");

  const membership = buildMentionReadIndex([{ id: "profile-codex", name: "codex", kind: "agent", mention: "codex" }]);
  const resolved = splitMentionSegments("@codex do it", withWrittenInvocationTargets(membership, "@codex do it"))[0];
  assert.equal(resolved.target.subjectId, "agent:profile-codex");
  assert.equal(resolved.target.unresolved, undefined);

  const unresolvedTarget = splitMentionSegments("@codex do it", withWrittenInvocationTargets(buildMentionReadIndex([]), "@codex do it"))[0].target;
  assert.equal(mentionReadResolution({ target: unresolvedTarget, messageSequence: 5, memberReadSequences: { "written:codex": 99 } }).state, "unknown");
  assert.equal(mentionReadResolution({ target: unresolvedTarget, messageSequence: 5, memberReadSequences: {} }).state, "unknown");
});

test("the draft paints exactly the mentions the sent message will chip", () => {
  const spans = (text) => composerMentionSpans(text, INDEX, "user:u-yiming")
    .map(({ start, end, kind, self }) => ({ text: text.slice(start, end), kind, ...(self ? { self } : {}) }));
  // A member name ends where the name ends: CJK text, full-width punctuation
  // and the CJK brackets around it are not part of the mention. Because `@codex`
  // is a harness preset and spaceless CJK text closes summons too, it paints as
  // a summon just like `@codex 的输出`.
  assert.deepEqual(spans("请 @legend，看（@codex-mba）和 @codex的输出。"), [
    { text: "@legend", kind: "user" },
    { text: "@codex-mba", kind: "agent" },
    { text: "@codex", kind: "summon" },
  ]);
  // Markdown bold/emphasis and CJK brackets summon cleanly; fullwidth `？` and
  // RFC 6531 emails stay plain text.
  assert.deepEqual(spans("**@cursor**、（@grok）请@claude看下"), [
    { text: "@cursor", kind: "summon" },
    { text: "@grok", kind: "summon" },
    { text: "@claude", kind: "summon" },
  ]);
  assert.deepEqual(spans("**@claude**？ 要不要叫 @claude？ 用户@claude.com @claude*"), []);
  // Full-width ＠ addresses the same member; the viewer's own mention is marked.
  assert.deepEqual(spans("＠yiming-hu 看"), [{ text: "＠yiming-hu", kind: "user", self: true }]);
  // Unknown names, e-mail addresses, code spans and quotes never become chips.
  assert.deepEqual(spans("@nobody a@legend.com `@legend`\n> @legend"), []);
});

test("a summon paints its whole written expression, flagging malformed conditions", () => {
  const text = "@codex repo:owner/xmatrix 修一下 @auto repo:owner/xmatrix pwd:/tmp";
  const spans = composerMentionSpans(text, INDEX);
  assert.deepEqual(spans.map(({ start, end, kind }) => ({ text: text.slice(start, end), kind })), [
    { text: "@codex repo:owner/xmatrix", kind: "summon" },
    { text: "@auto repo:owner/xmatrix pwd:/tmp", kind: "summon" },
  ]);
  assert.equal(spans[0].invalid, undefined);
  assert.equal(spans[1].invalid, true);
  const handoffText = "@codex:1:handoff:@claude machine:Laptop model:opus 继续 @codex:2:handoff:@codex harness:claude";
  const handoffSpans = composerMentionSpans(handoffText, INDEX);
  assert.deepEqual(
    handoffSpans.map(({ start, end, kind, invalid }) => ({ text: handoffText.slice(start, end), kind, ...(invalid ? { invalid } : {}) })),
    [
      { text: "@codex:1:handoff:@claude machine:Laptop model:opus", kind: "summon" },
      { text: "@codex:2:handoff:@codex harness:claude", kind: "summon", invalid: true },
    ],
  );
});

test("a draft mention carries the face its sent chip leads with; @auto has no one yet", () => {
  const text = "@legend @codex 看 @auto";
  const faces = composerMentionSpans(text, INDEX).map(({ start, end, face }) => [text.slice(start, end), face?.kind, face?.harness ?? face?.id]);
  assert.deepEqual(faces, [
    ["@legend", "user", "u-legend"],
    ["@codex", "agent", "codex"],
    ["@auto", undefined, undefined],
  ]);
});

test("an index is the same only while every written name resolves to the same member drawn the same way", () => {
  const rebuilt = (change = (candidate) => candidate) => buildMentionReadIndex(CANDIDATES.map((candidate) => change({ ...candidate })));
  // A Channel replaced by a message or a presence report: same members, new objects.
  assert.equal(sameValue(INDEX, rebuilt()), true);
  assert.equal(sameValue(INDEX, rebuilt((candidate) => ({ ...candidate, status: "busy" }))), true);
  // A rename, a different face, a different person behind a name, a new or lost member. A new picture is not a
  // change here: the face directory carries pictures, the index only whose face each mention draws.
  const yiming = (change) => (candidate) => (candidate.id === "user:u-yiming" ? { ...candidate, ...change } : candidate);
  assert.equal(sameValue(INDEX, rebuilt(yiming({ name: "Yiming H" }))), false);
  assert.equal(sameValue(INDEX, rebuilt(yiming({ face: { kind: "external", name: "Yiming Hu", imageUrl: "/b.png" } }))), false);
  assert.equal(sameValue(INDEX, rebuilt(yiming({ id: "user:u-other" }))), false);
  assert.equal(sameValue(INDEX, buildMentionReadIndex(CANDIDATES.slice(1))), false);
  // `@Yiming` is ambiguous in INDEX; once one of the two is gone it names the other.
  const unambiguous = buildMentionReadIndex(CANDIDATES.filter((candidate) => candidate.id !== "user:u-yiming"));
  assert.equal(sameValue(unambiguous, buildMentionReadIndex(CANDIDATES.filter((candidate) => candidate.id !== "user:u-legend"))), false);
  // A written fallback is unresolved; the launch that names it is not.
  const written = withWrittenInvocationTargets(INDEX, "@claude 看一下");
  const launched = withInvocationMentionTargets(INDEX, [{ instanceId: "written:claude", targetName: "claude", sourceMention: "@claude" }]);
  assert.equal(sameValue(written, launched), false);
  // No launches: the index is the answer itself, not a copy per text run.
  assert.equal(withInvocationMentionTargets(INDEX, []), INDEX);
});
