const assert = require("node:assert/strict");
const test = require("node:test");
require("./typescript-require.cjs").installTypeScriptRequire();

const {
  compactChannelHistoryWindow,
  compareHistoryOrder,
  earlierPositionCursor,
  earliestPositionCursor,
  filterHistoryForChannel,
  formatMessageDateTime,
  formatMessageTimestamp,
  historyPageProvesSequenceHead,
  laterPositionCursor,
  mergeChannelHistory,
  resolveAppliedChannelHasOlder,
  resolveEffectivePresentedHead,
  resolveIncrementalCatchUpWatermark,
  sortChannelHistory,
  commandResultHistoryMessage,
  editedHistoryMessage,
} = require("./channel-history.ts");

/** `count` consecutive sequences starting at `first`. */
function sequences(first, count) {
  return Array.from({ length: count }, (_, index) => index + first);
}

test("formatMessageDateTime names the zone it rendered the message in", () => {
  /* This is the string a reader lifts out of the timeline — into a screenshot,
     a channel message, an agent prompt — so it has to survive the trip. The
     compact label keeps its zone-less form; only this one states the zone. */
  assert.equal(
    formatMessageDateTime("2026-12-31T16:30:00Z", "en-US", "Asia/Shanghai"),
    "1/1/2027, 12:30 AM GMT+8"
  );
  assert.equal(
    formatMessageDateTime("2026-12-31T16:30:00Z", "en-US", "UTC"),
    "12/31/2026, 4:30 PM UTC"
  );
});

test("formatMessageTimestamp progressively reveals older calendar context", () => {
  const referenceTime = new Date("2026-07-11T04:00:00Z");
  const format = (value) => formatMessageTimestamp(value, referenceTime, "en-US", "Asia/Shanghai");

  assert.equal(format("2026-07-11T03:00:00Z"), "11:00 AM", "today only needs the time");
  assert.equal(format("2026-07-10T03:00:00Z"), "Yesterday 11:00 AM");
  assert.equal(format("2026-07-07T03:00:00Z"), "Tue 11:00 AM", "recent days use the weekday");
  assert.equal(format("2026-07-01T03:00:00Z"), "7/1, 11:00 AM", "older dates in this year omit the year");
  assert.equal(format("2025-12-31T03:00:00Z"), "12/31/2025, 11:00 AM", "other years stay unambiguous");
});

test("formatMessageTimestamp uses the user's calendar day at timezone boundaries", () => {
  assert.equal(
    formatMessageTimestamp(
      "2026-07-10T15:30:00Z",
      new Date("2026-07-10T16:30:00Z"),
      "en-US",
      "Asia/Shanghai"
    ),
    "Yesterday 11:30 PM"
  );
});

test("formatMessageTimestamp localizes relative days and weekdays", () => {
  const referenceTime = new Date("2026-07-11T04:00:00Z");
  const format = (value) => formatMessageTimestamp(value, referenceTime, "zh-CN", "Asia/Shanghai");

  assert.equal(format("2026-07-10T03:00:00Z"), "昨天 11:00");
  assert.equal(format("2026-07-07T03:00:00Z"), "周二11:00");
});

test("filterHistoryForChannel rejects messages from other channels", () => {
  const messages = [
    { messageId: "a1", channelId: "a", sentAt: "2026-05-22T00:00:01Z" },
    { messageId: "b1", channelId: "b", sentAt: "2026-05-22T00:00:02Z" },
    { messageId: "missing-channel", sentAt: "2026-05-22T00:00:03Z" },
  ];

  assert.deepEqual(
    filterHistoryForChannel("a", messages).map((message) => message.messageId),
    ["a1"]
  );
});

test("a later page supersedes presented rows on the same messageId", () => {
  const online = [
    { messageId: "a1", channelId: "a", sequence: 1, sentAt: "2026-05-22T00:00:01Z", body: "online" },
    { messageId: "a2", channelId: "a", sequence: 2, sentAt: "2026-05-22T00:00:02Z", body: "online" },
  ];
  const presented = mergeChannelHistory("a", [], online);
  assert.deepEqual(presented.map((message) => message.body), ["online", "online"]);

  // Its rows supersede presented rows by messageId; older presented rows stay.
  const replica = [
    { messageId: "a2", channelId: "a", sequence: 2, sentAt: "2026-05-22T00:00:02Z", body: "verified" },
    { messageId: "a3", channelId: "a", sequence: 3, sentAt: "2026-05-22T00:00:03Z", body: "verified" },
  ];
  const converged = mergeChannelHistory("a", presented, replica);
  assert.deepEqual(
    converged.map((message) => [message.messageId, message.body]),
    [
      ["a1", "online"],
      ["a2", "verified"],
      ["a3", "verified"],
    ],
  );
});

test("mergeChannelHistory dedupes and never merges cross-channel messages", () => {
  const current = [
    { messageId: "a2", channelId: "a", sequence: 2, sentAt: "2026-05-22T00:00:02Z" },
    { messageId: "b1", channelId: "b", sequence: 1, sentAt: "2026-05-22T00:00:01Z" },
  ];
  const incoming = [
    { messageId: "a1", channelId: "a", sequence: 1, sentAt: "2026-05-22T00:00:01Z" },
    { messageId: "a2", channelId: "a", sequence: 2, sentAt: "2026-05-22T00:00:03Z", body: "edited" },
    { messageId: "b2", channelId: "b", sequence: 3, sentAt: "2026-05-22T00:00:03Z" },
  ];

  const merged = mergeChannelHistory("a", current, incoming);

  assert.deepEqual(
    merged.map((message) => [message.messageId, message.channelId, message.body]),
    [
      ["a1", "a", undefined],
      ["a2", "a", "edited"],
    ]
  );
});

test("a compacted cache advertises omitted history instead of claiming exact EOF", () => {
  const messages = Array.from({ length: 121 }, (_, index) => ({
    messageId: `a${index + 1}`,
    channelId: "a",
    sequence: index + 1,
    sentAt: new Date((index + 1) * 1000).toISOString(),
  }));
  const compacted = compactChannelHistoryWindow("a", messages, false, 120);

  assert.deepEqual(compacted.messages.map((message) => message.sequence),
    sequences(2, 120));
  assert.equal(compacted.hasOlderMessages, true);
});

test("a send's own reply never erases the answer the Hub already pushed for it", () => {
  const sent = { messageId: "m1", channelId: "a", sequence: 4, sentAt: "2026-10-22T08:29:03.019Z", body: "@claude:1 /effort max" };
  const controls = [{ kind: "effort", target: "claude:1", status: "switched", selected: "max" }];
  // The answer arrives first, on the echo the reader holds.
  const answered = commandResultHistoryMessage([sent], { messageId: "m1", annotationId: "a1", payload: { controls } });
  const held = mergeChannelHistory("a", [], [answered]);
  // Then the send returns the message as committed, before any answer.
  const [merged] = mergeChannelHistory("a", held, [{ ...sent, mentionReadStatuses: [] }]);
  assert.deepEqual(merged.commandResult, { controls });
  assert.deepEqual(merged.mentionReadStatuses, [], "the newer frame's own fields still apply");
  // A recall is the one frame that does end what the Hub judged.
  const [recalled] = mergeChannelHistory("a", [merged], [{ ...sent, body: "", recalledAt: "2026-10-22T08:30:00Z" }]);
  assert.equal(recalled.commandResult, undefined);
});

test("live questionnaire settlement updates the card block in place and survives later echoes without any extra message row", () => {
  const card = { messageId: "message:card-1", channelId: "a", sequence: 7, sentAt: "2026-10-22T08:29:03.019Z", body: "1. Option A" };
  const settled = commandResultHistoryMessage([card], {
    messageId: "message:card-1",
    annotationId: "questionnaire:message:card-1",
    namespace: "xmatrix.questionnaire",
    payload: { state: "cancelled", reason: "interrupted" },
  });
  assert.deepEqual(settled.questionnaireState, { state: "cancelled", reason: "interrupted" });
  const held = mergeChannelHistory("a", [], [settled]);
  const [merged] = mergeChannelHistory("a", held, [{ ...card }]);
  assert.deepEqual(merged.questionnaireState, { state: "cancelled", reason: "interrupted" });
});

test("partial history and live command answers converge in either order without losing a Run's result", () => {
  const message = { messageId: "summon", channelId: "a", sentAt: "2026-10-22T00:00:00Z", body: "@auto" };
  const fallback = { id: "fallback", text: "Trying another Machine", at: "2026-10-22T00:00:01Z", runId: "first" };
  const failure = { id: "failure", text: "The replacement failed to start", at: "2026-10-22T00:00:02Z", runId: "second" };
  const snapshot = { ...message, commandResult: { notes: [fallback] } };
  const live = { messageId: message.messageId, annotationId: failure.id, payload: { note: failure } };
  const pushed = commandResultHistoryMessage([message], live);
  const [lateHistory] = mergeChannelHistory("a", [pushed], [snapshot]);
  const earlyHistory = commandResultHistoryMessage([snapshot], live);
  assert.deepEqual(lateHistory.commandResult, { notes: [fallback, failure] });
  assert.deepEqual(lateHistory.commandResult, earlyHistory.commandResult);
  const [replayed] = mergeChannelHistory("a", [lateHistory], [snapshot, lateHistory]);
  assert.deepEqual(replayed.commandResult, lateHistory.commandResult, "replays never duplicate a fact");
  assert.deepEqual(pushed.commandResult.notes, [failure], "held snapshots are not mutated");
});

test("a partial note snapshot cannot erase a switch's answer and a stale note cannot undo its correction", () => {
  const message = { messageId: "stop", channelId: "a", sentAt: "2026-10-22T00:00:00Z" };
  const controls = [{ kind: "effort", target: "claude:1", status: "switched", selected: "max" }];
  const waiting = { id: "stop", text: "Waiting for the Machine", at: "2026-10-22T00:00:01Z" };
  const confirmed = { ...waiting, text: "Stopped", at: "2026-10-22T00:00:02Z", stopOutcome: "stopped" };
  const held = { ...message, commandResult: { controls, notes: [confirmed] } };
  const snapshot = { ...message, commandResult: { notes: [waiting] } };
  const [merged] = mergeChannelHistory("a", [held], [snapshot]);
  assert.deepEqual(merged.commandResult, held.commandResult);
  const staleEvent = commandResultHistoryMessage([merged], { messageId: message.messageId,
    annotationId: waiting.id, payload: { note: waiting } });
  assert.deepEqual(staleEvent.commandResult, held.commandResult, "live and history use the same fact merge");
});

test("an edited system note replaces the held text live, keeps what accrued, and never goes back", () => {
  const note = { messageId: "support-access:grant-1:2026-11-24T14:00:00.000Z", channelId: "a", sequence: 3,
    sentAt: "2026-11-24T14:00:00.000Z", body: "xMatrix support read this conversation (2026-11-24 14:00 UTC).",
    metadata: { xmatrixProvenance: "system_fact", supportAccess: { grantId: "grant-1", spaceId: "s" } },
    reactions: [{ emoji: "eyes", count: 1 }] };
  const window = [{ messageId: "m1", channelId: "a", sequence: 1, sentAt: "2026-11-24T13:59:00.000Z", body: "hi" }, note];
  const update = (reads, editedAt) => ({ messageId: note.messageId, channelId: "a", sequence: 3, sentAt: note.sentAt,
    body: `xMatrix support read this conversation ${reads} times (latest 14:0${reads} UTC).`, editedAt,
    entityVersion: reads, metadata: note.metadata });
  const third = editedHistoryMessage(window, update(3, "2026-11-24T14:03:00.000Z"));
  assert.equal(third.body, "xMatrix support read this conversation 3 times (latest 14:03 UTC).");
  assert.deepEqual(third.reactions, note.reactions, "an update carries no reactions; the held ones stay");
  const merged = mergeChannelHistory("a", window, [third]);
  assert.deepEqual(merged.map((message) => message.body), ["hi", third.body]);
  assert.equal(editedHistoryMessage(merged, update(2, "2026-11-24T14:02:00.000Z")), undefined,
    "an earlier edit arriving late is not applied");
  assert.equal(editedHistoryMessage([window[0]], update(3, "2026-11-24T14:03:00.000Z")), undefined,
    "a note not held is read with its window");
  assert.equal(editedHistoryMessage([{ ...note, recalledAt: "2026-11-24T14:04:00.000Z" }],
    update(3, "2026-11-24T14:03:00.000Z")), undefined, "a recalled message stays recalled");
  assert.equal(editedHistoryMessage([third], update(4, "not-a-valid-timestamp")), undefined,
    "a malformed/NaN editedAt never overwrites a valid held edit");
  const sameMsNextVersion = editedHistoryMessage([third], update(4, "2026-11-24T14:03:00.000Z"));
  assert.equal(sameMsNextVersion?.entityVersion, 4,
    "a strictly higher entityVersion applies even when editedAt lands in the same millisecond");
  assert.equal(editedHistoryMessage([sameMsNextVersion], update(3, "2026-11-24T14:05:00.000Z")), undefined,
    "a strictly older entityVersion is rejected even if its editedAt timestamp is later");
});

test("a recall is final: a page read before it reached the Hub does not bring the message back", () => {
  const sentAt = "2026-11-30T10:00:00.000Z";
  const original = { messageId: "m1", channelId: "c", sequence: 1, sentAt, body: "hello" };
  const recalled = { ...original, body: "", recalledAt: "2026-11-30T10:01:00.000Z" };
  const afterRecall = mergeChannelHistory("c", [original], [recalled]);
  assert.equal(afterRecall[0].recalledAt, recalled.recalledAt);
  const staleRead = mergeChannelHistory("c", afterRecall, [original]);
  assert.equal(staleRead[0].recalledAt, recalled.recalledAt);
  assert.equal(staleRead[0].body, "");
});

test("sortChannelHistory unifies sequence stream and fractional block positions into one total order", () => {
  const m1 = { messageId: "m1", channelId: "c", sequence: 1, sentAt: "2026-12-01T20:00:00Z", body: "block 1" };
  const m2 = { messageId: "m2", channelId: "c", sequence: 2, sentAt: "2026-12-01T20:01:00Z", body: "block 2" };
  const m3 = {
    messageId: "m3-under-1",
    channelId: "c",
    sequence: 3,
    position: "00000000000000000011",
    parentMessageId: "m1",
    sentAt: "2026-12-01T20:30:00Z",
    body: "inserted under block 1 thirty minutes later",
  };
  const merged = mergeChannelHistory("c", [m1, m2], [m3]);
  assert.deepEqual(merged.map((m) => m.messageId), ["m1", "m3-under-1", "m2"]);
  assert.equal(merged[1].parentMessageId, "m1");

  const liveAnchored = {
    messageId: "live-anchored-1",
    position: "00000000000000000012",
    sentAt: "2026-12-01T20:35:00.000Z",
    body: "anchored live work row under m1",
    writing: true,
  };
  const liveTail = {
    messageId: "live-1",
    sentAt: "2026-12-01T10:15:00.000Z",
    body: "streaming tail row",
    writing: true,
  };
  const withLive = [...merged, liveAnchored, liveTail].sort(compareHistoryOrder);
  assert.deepEqual(withLive.map((m) => m.messageId), ["m1", "m3-under-1", "live-anchored-1", "m2", "live-1"]);
});

test("editedHistoryMessage keeps pre-streak previousBody across consecutive same-human edits and survives history refresh", () => {
  const daniel = { kind: "user", userId: "u-daniel", label: "Daniel" };
  const agent = { kind: "agent", instanceId: "ch:2", label: "antigravity:2" };
  const original = {
    messageId: "m-agent",
    channelId: "c",
    sequence: 7,
    sentAt: "2026-12-05T12:22:00.000Z",
    body: "原句。",
  };
  const v2 = editedHistoryMessage([original], {
    ...original,
    body: "原句。这是什么意思？",
    previousBody: "原句。",
    editedAt: "2026-12-05T12:24:00.000Z",
    editedBy: daniel,
  });
  assert.equal(v2.previousBody, "原句。");

  // Second consecutive flush by Daniel preserves "原句。" instead of overwriting with v2.
  const v3 = editedHistoryMessage([v2], {
    ...original,
    body: "原句。这是什么意思？展开说说。",
    previousBody: "原句。这是什么意思？",
    editedAt: "2026-12-05T12:24:10.000Z",
    editedBy: daniel,
  });
  assert.equal(v3.previousBody, "原句。");

  // Background GET /history refresh omits previousBody: held baseline survives while body matches.
  const [afterRefresh] = mergeChannelHistory("c", [v3], [{
    messageId: "m-agent",
    channelId: "c",
    sequence: 7,
    sentAt: original.sentAt,
    body: v3.body,
    editedAt: v3.editedAt,
    editedBy: daniel,
  }]);
  assert.equal(afterRefresh.previousBody, "原句。");

  // Once an Agent reduces the block, previousBody resets to the pre-agent body (v3).
  const v4 = editedHistoryMessage([afterRefresh], {
    ...original,
    body: "原句（已补充说明）。",
    previousBody: v3.body,
    editedAt: "2026-12-05T12:25:00.000Z",
    editedBy: agent,
  });
  assert.equal(v4.previousBody, v3.body);
});

test("mergeChannelHistory never rolls a newer confirmed edit back to a stale history read or older version", () => {
  const heldNew = {
    messageId: "m-edit",
    channelId: "c",
    sequence: 9,
    sentAt: "2026-12-06T12:00:00.000Z",
    body: "我已经打的新消息",
    entityVersion: 3,
    editedAt: "2026-12-06T12:00:05.000Z",
  };
  const staleV1 = {
    messageId: "m-edit",
    channelId: "c",
    sequence: 9,
    sentAt: "2026-12-06T12:00:00.000Z",
    body: "旧消息",
    entityVersion: 1,
  };
  const staleV2 = {
    messageId: "m-edit",
    channelId: "c",
    sequence: 9,
    sentAt: "2026-12-06T12:00:00.000Z",
    body: "旧消息（中间版本）",
    entityVersion: 2,
    editedAt: "2026-12-06T12:00:02.000Z",
  };
  const [afterV1] = mergeChannelHistory("c", [heldNew], [staleV1]);
  assert.equal(afterV1.body, "我已经打的新消息");
  assert.equal(afterV1.entityVersion, 3);

  const [afterV2] = mergeChannelHistory("c", [afterV1], [staleV2]);
  assert.equal(afterV2.body, "我已经打的新消息");
  assert.equal(afterV2.entityVersion, 3);

  // Even without entityVersion, an unedited or older-editedAt snapshot cannot revert an edited message.
  const heldNoVer = {
    messageId: "m-edit-ts",
    channelId: "c",
    sequence: 10,
    sentAt: "2026-12-06T12:00:00.000Z",
    body: "更新后的消息",
    editedAt: "2026-12-06T12:00:08.000Z",
  };
  const [afterStaleRead] = mergeChannelHistory("c", [heldNoVer], [{
    messageId: "m-edit-ts",
    channelId: "c",
    sequence: 10,
    sentAt: "2026-12-06T12:00:00.000Z",
    body: "旧消息",
  }]);
  assert.equal(afterStaleRead.body, "更新后的消息");
});

test("earliestPositionCursor falls back to effectiveBlockPosition for legacy rows and orders by document position", () => {
  const m41 = { messageId: "m-41", channelId: "c", sequence: 41, sentAt: "2026-12-06T16:05:00.000Z", body: "q" };
  const m47 = { messageId: "m-47", channelId: "c", sequence: 47, position: "0000000000000000041k", sentAt: "2026-12-06T16:08:00.000Z", body: "a" };
  const m60 = { messageId: "m-60", channelId: "c", sequence: 60, position: "0000000000000000041v", sentAt: "2026-12-06T18:08:00.000Z", body: "a2" };
  const m50 = { messageId: "m-50", channelId: "c", sequence: 50, sentAt: "2026-12-06T16:23:00.000Z", body: "pr" };
  const m59 = { messageId: "m-59", channelId: "c", sequence: 59, sentAt: "2026-12-06T17:16:00.000Z", body: "rel" };

  assert.deepEqual(earliestPositionCursor([m59, m50]), {
    beforePosition: "0000000000000000050",
    beforeMessageId: "m-50",
  });
  assert.deepEqual(earliestPositionCursor([m50, m60, m47]), {
    beforePosition: "0000000000000000041k",
    beforeMessageId: "m-47",
  });
  assert.deepEqual(
    earlierPositionCursor(
      { beforePosition: "0000000000000000050", beforeMessageId: "m-50" },
      { beforePosition: "0000000000000000041v", beforeMessageId: "m-60" },
    ),
    { beforePosition: "0000000000000000041v", beforeMessageId: "m-60" },
  );
  assert.deepEqual(
    laterPositionCursor(
      { beforePosition: "0000000000000000041", beforeMessageId: "m-41" },
      { beforePosition: "0000000000000000050", beforeMessageId: "m-50" },
    ),
    { beforePosition: "0000000000000000050", beforeMessageId: "m-50" },
  );
  assert.deepEqual(sortChannelHistory([m59, m60, m50, m47, m41]).map((m) => m.messageId), [
    "m-41", "m-47", "m-60", "m-50", "m-59",
  ]);
});

test("historyPageProvesSequenceHead and resolveEffectivePresentedHead prevent reconnect tail jumps from skipping mid-document inserts", () => {
  assert.equal(historyPageProvesSequenceHead({ hasMore: true }), false);
  assert.equal(historyPageProvesSequenceHead({ hasMore: false, beforePosition: "0000000000000000050" }), false);
  assert.equal(historyPageProvesSequenceHead({ hasMore: false, beforeSequence: 50 }), false);
  assert.equal(historyPageProvesSequenceHead({ hasMore: false }), true);
  assert.equal(historyPageProvesSequenceHead({ hasMore: false, afterSequence: 120 }), true);
  assert.equal(historyPageProvesSequenceHead({ hasMore: true, afterSequence: 120 }), false);

  assert.equal(resolveEffectivePresentedHead(122, 120), 120);
  assert.equal(resolveEffectivePresentedHead(121, 122), 122);
  assert.equal(resolveEffectivePresentedHead(59, undefined), 59);
  assert.equal(resolveEffectivePresentedHead(0, 120), 0);

  // Missing watermark must NEVER infer afterSequence from displayed tail (e.g. #122):
  // returns undefined so caller rebuilds an authoritative order=position window.
  assert.equal(resolveIncrementalCatchUpWatermark({ forceRefresh: true }), undefined);
  assert.equal(resolveIncrementalCatchUpWatermark({ tailContiguous: true }), undefined);
  assert.equal(resolveIncrementalCatchUpWatermark({ confirmedHead: 120, forceRefresh: true }), 120);
  assert.equal(resolveIncrementalCatchUpWatermark({ manifestGap: 120, forceRefresh: true }), 120);
  assert.equal(resolveIncrementalCatchUpWatermark({ confirmedHead: 120, manifestGap: 122 }), 120);
  assert.equal(resolveIncrementalCatchUpWatermark({ confirmedHead: 120, sparseTail: true }), undefined);
});

test("mergeChannelHistory preserves held attachments when an edit response omits attachments, and clears them on recall", () => {
  const held = {
    messageId: "m-att",
    channelId: "c",
    sequence: 47,
    sentAt: "2026-12-06T16:08:00.000Z",
    body: "Done\n\n![image.png](attachment:1)",
    entityVersion: 2,
    editedAt: "2026-12-06T22:04:10.000Z",
    attachments: [{ id: "att-1", name: "image.png", mimeType: "image/png", size: 1234 }],
  };
  const [afterEditWithoutAttachments] = mergeChannelHistory("c", [held], [{
    messageId: "m-att",
    channelId: "c",
    sequence: 47,
    sentAt: "2026-12-06T16:08:00.000Z",
    body: "Done\n\n![image.png](attachment:1)\n\nFollow-up",
    entityVersion: 3,
    editedAt: "2026-12-06T22:04:16.000Z",
  }]);
  assert.equal(afterEditWithoutAttachments.body, "Done\n\n![image.png](attachment:1)\n\nFollow-up");
  assert.deepEqual(afterEditWithoutAttachments.attachments, held.attachments);

  const [afterRecall] = mergeChannelHistory("c", [afterEditWithoutAttachments], [{
    messageId: "m-att",
    channelId: "c",
    sequence: 47,
    sentAt: "2026-12-06T16:08:00.000Z",
    body: "",
    recalledAt: "2026-12-06T22:05:00.000Z",
    attachments: [],
  }]);
  assert.deepEqual(afterRecall.attachments, []);
});

test("resolveAppliedChannelHasOlder keeps channel-start proven when a slower overlapping tail page arrives, while preserving sparse gap filling", () => {
  const makeMsg = (id, seq) => ({ messageId: id, sequence: seq, sentAt: "2026-12-14T20:00:00.000Z" });
  const fullWindow = [
    ...Array.from({ length: 13 }, (_, idx) => makeMsg(`prose-${idx + 1}`, idx + 1)),
    ...Array.from({ length: 99 }, (_, idx) => makeMsg(`call-${idx + 1}`, idx + 14)),
  ];
  const lateTail = [makeMsg("prose-13", 13), ...Array.from({ length: 99 }, (_, idx) => makeMsg(`call-${idx + 1}`, idx + 14))];
  const fullCursor = earliestPositionCursor(fullWindow);
  const tailCursor = earliestPositionCursor(lateTail);

  // Late tail page arriving after older-page fetch already reached channel start (prose-1):
  // held window starts strictly earlier, overlaps prose-13, and matches contentRevision=1.
  assert.equal(resolveAppliedChannelHasOlder({
    heldMessages: fullWindow,
    heldHasOlder: false,
    heldOlderCursor: fullCursor,
    heldContentRevision: 1,
    incomingMessages: lateTail,
    incomingHasOlder: true,
    incomingOlderCursor: tailCursor,
    incomingContentRevision: 1,
  }), false);

  // Even when a new message arrived after prewarm so the tail shifted forward by 1 (call-1..call-100),
  // held window still starts strictly earlier, overlaps call-1, and matches contentRevision=1.
  const shiftedTail = Array.from({ length: 100 }, (_, idx) => makeMsg(`call-${idx + 1}`, idx + 14));
  assert.equal(resolveAppliedChannelHasOlder({
    heldMessages: fullWindow,
    heldHasOlder: false,
    heldOlderCursor: fullCursor,
    heldContentRevision: 1,
    incomingMessages: shiftedTail,
    incomingHasOlder: true,
    incomingContentRevision: 1,
  }), false);

  // Sparse realtime WS tail has no olderPositionCursor: must keep incoming hasMore=true.
  assert.equal(resolveAppliedChannelHasOlder({
    heldMessages: [makeMsg("call-99", 112)],
    heldHasOlder: false,
    heldOlderCursor: undefined,
    heldContentRevision: 1,
    incomingMessages: lateTail,
    incomingHasOlder: true,
    incomingOlderCursor: tailCursor,
    incomingContentRevision: 1,
  }), true);

  // Sparse cache with a real middle gap (no overlap on incoming boundary prose-13): must keep true.
  const gappedHeld = Array.from({ length: 5 }, (_, idx) => makeMsg(`prose-${idx + 1}`, idx + 1));
  assert.equal(resolveAppliedChannelHasOlder({
    heldMessages: gappedHeld,
    heldHasOlder: false,
    heldOlderCursor: earliestPositionCursor(gappedHeld),
    heldContentRevision: 1,
    incomingMessages: lateTail,
    incomingHasOlder: true,
    incomingOlderCursor: tailCursor,
    incomingContentRevision: 1,
  }), true);

  // Content revision changed: must re-verify history integrity even when IDs overlap.
  assert.equal(resolveAppliedChannelHasOlder({
    heldMessages: fullWindow,
    heldHasOlder: false,
    heldOlderCursor: fullCursor,
    heldContentRevision: 1,
    incomingMessages: lateTail,
    incomingHasOlder: true,
    incomingOlderCursor: tailCursor,
    incomingContentRevision: 2,
  }), true);

  // Missing content revision on either side: conservatively re-verify history integrity.
  assert.equal(resolveAppliedChannelHasOlder({
    heldMessages: fullWindow,
    heldHasOlder: false,
    heldOlderCursor: fullCursor,
    heldContentRevision: undefined,
    incomingMessages: lateTail,
    incomingHasOlder: true,
    incomingOlderCursor: tailCursor,
    incomingContentRevision: 1,
  }), true);
  assert.equal(resolveAppliedChannelHasOlder({
    heldMessages: fullWindow,
    heldHasOlder: false,
    heldOlderCursor: fullCursor,
    heldContentRevision: 1,
    incomingMessages: lateTail,
    incomingHasOlder: true,
    incomingOlderCursor: tailCursor,
    incomingContentRevision: undefined,
  }), true);

  // Held window still has older pages: stays true.
  assert.equal(resolveAppliedChannelHasOlder({
    heldMessages: fullWindow,
    heldHasOlder: true,
    heldOlderCursor: fullCursor,
    heldContentRevision: 1,
    incomingMessages: lateTail,
    incomingHasOlder: false,
    incomingOlderCursor: tailCursor,
    incomingContentRevision: 1,
  }), true);
});
