import assert from "node:assert/strict";
import { test } from "node:test";
import { PostgresAgentInboxRepository } from "@xmatrix/db";
import {
  extractAgentInboxWakeSpec,
  isNonDocumentRuntimeRecord,
  QUESTIONNAIRE_ANSWER_KIND,
} from "@xmatrix/protocol";
import { agentInboxFrame, deliverAgentInboxWake } from "../src/agent-inbox.ts";
import { renderLaunchContext } from "../src/agent-launch-context.ts";
import { loadDocumentWindows, needsDocumentWindow, renderAgentTurnMessage } from "../src/agent-turn-message.ts";
import { advanceTurnRetry, parseHubTurnRetry, turnRetryNotice } from "../src/agent-turn-retry-policy.ts";
import { isVisibleDocumentChunk, projectChannelDocumentWindow } from "../src/channel-document-adapter.ts";
import { AgentChannelHistory } from "../src/runtime-transport/agent-channel-history.ts";
import { AgentInstanceRuntimeTransport } from "../src/runtime-transport/agent-instance-port.ts";
import { HumanRuntimeTransport } from "../src/runtime-transport/human-port.ts";
import { inboxDelivery, legacyInboxAck } from "../src/runtime-transport/inbox-delivery.ts";
import { forAll } from "./support/property.mjs";
import { agentInstanceAttachment, FakeSocket } from "./support/runtime-transport.mjs";

const CHANNEL_ID = "channel-ack-cursor";
const TAIL = 20;
const CORPUS = Array.from({ length: TAIL }, (_, i) => ({
  messageId: `message-${i + 1}`,
  channelId: CHANNEL_ID,
  sequence: i + 1,
  from: { kind: "user", label: "Yiming", userId: "user-1", email: "yiming@example.com" },
  body: `message ${i + 1}`,
  sentAt: new Date(Date.UTC(2026, 7, 4, 12, i)).toISOString(),
}));

const makeSession = (instanceId, principalExtra = {}, runExtra = {}) => ({
  principal: { ownerUserId: "user-1", agentId: "agent-1", runId: "run-1", executionKey: "exec-1", channelId: CHANNEL_ID, ...principalExtra },
  run: { instanceId, channelId: CHANNEL_ID, ...runExtra },
});

const makeAgSession = (runExtra = {}) =>
  makeSession("antigravity:1", { agentId: "antigravity:1", agentName: "antigravity" }, { channelInstanceId: "1", ...runExtra });

const makePort = (ackedSequence, corpus = CORPUS) =>
  new AgentChannelHistory({
    read: async ({ limit, afterSequence }) => ({
      messages: afterSequence !== undefined
        ? corpus.filter((e) => e.sequence > afterSequence).slice(0, limit)
        : corpus.slice(Math.max(0, corpus.length - limit)),
      headSequence: TAIL,
      ackedSequence,
    }),
    serializeAgent: () => ({ id: "agent-1" }),
  });

const replayedSeqs = (batch) => batch.filter((f) => f.type === "channel_history_replay").map((f) => f.message.sequence);
const replayIntents = (batch) => batch.filter((f) => f.type === "channel_history_replay").map((f) => f.deliveryIntent ?? "work");
const humanEdited = (messageId, sequence, body, editedAt, extra = {}) => {
  const daniel = { kind: "user", label: "Daniel", userId: "user-1", email: "d@example.com" };
  return { messageId, channelId: CHANNEL_ID, sequence, entityVersion: 2, from: daniel, editedBy: daniel, body, sentAt: "2026-12-14T15:00:33.007Z", editedAt, ...extra };
};

test("property: monotonic ack-cursor floor, join orientation vs catch-up work, and non-rewinding replays", async () => {
  await forAll(0xac4c0123, 60, async (rng) => {
    const acked = rng.pick([0, 0, rng.int(1, TAIL - 1), TAIL]);
    const hasWaterline = rng.bool(0.5);
    const afterSeq = hasWaterline ? rng.pick([0, rng.int(1, TAIL), 999]) : undefined;
    const historyLimit = rng.pick([0, 3, 5, 50]);
    const history = makePort(acked);
    const s = makeSession(`inst-${acked}-${afterSeq ?? "none"}`);
    const batch = await history.join(s, {
      type: "join_channel", channelId: CHANNEL_ID, historyLimit,
      ...(afterSeq !== undefined ? { afterSequence: afterSeq } : {}),
    });
    const seqs = replayedSeqs(batch);
    const frames = batch.filter((f) => f.type === "channel_history_replay");

    // Strictly ascending sequences bounded by TAIL.
    for (let i = 1; i < seqs.length; i += 1) assert.ok(seqs[i] > seqs[i - 1]);
    if (seqs.length > 0) assert.ok(seqs.at(-1) <= TAIL);

    if (acked === 0 && afterSeq === undefined) {
      if (historyLimit === 0) {
        assert.deepEqual(seqs, []);
      } else {
        assert.equal(seqs.length, Math.min(historyLimit, TAIL));
        assert.ok(frames.every((f) => f.deliveryIntent === "context" && !("interruptRequested" in f)));
      }
    } else {
      const floor = Math.min(TAIL, Math.max(acked, afterSeq ?? 0));
      const count = historyLimit === 0 ? Math.max(0, TAIL - floor) : Math.min(historyLimit, Math.max(0, TAIL - floor));
      const expected = Array.from({ length: count }, (_, i) => floor + i + 1);
      assert.deepEqual(seqs, expected);
      assert.ok(frames.every((f) => (f.deliveryIntent ?? "work") === "work" && f.interruptRequested === true));
    }

    // A stale replay request can never rewind below the durable ack cursor.
    const rewind = await history.replay(s, { type: "replay_channel_history", channelId: CHANNEL_ID, afterSequence: 1, historyLimit: 50 });
    assert.ok(replayedSeqs(rewind).every((seq) => seq > acked));
    if (acked === TAIL) assert.deepEqual(replayedSeqs(rewind), []);
  });
});

test("catch-up classification: steering, Auto summons, cross-channel relays, lifecycle commands, and connector receipts", async () => {
  // Steering vs exact address vs workTarget=none.
  const agentMsg = (seq, body, metadata) => ({ ...CORPUS[seq - 1], body, ...(metadata ? { metadata } : {}), from: { kind: "agent", label: "codex", identityId: "agent-peer", agentName: "codex", userId: "user-2" } });
  const steerCorpus = CORPUS.map((m) => (m.sequence === 18 ? agentMsg(18, "@builder:3 stop") : m.sequence === 19 ? agentMsg(19, "done", { xmatrixWorkTargetInstanceId: "all_live" }) : m.sequence === 20 ? agentMsg(20, "@daniel", { xmatrixWorkTargetInstanceId: "none" }) : m));
  const steerBatch = await makePort(17, steerCorpus).join(makeSession("inst-s", { agentName: "builder" }, { channelInstanceId: "3" }), { type: "join_channel", channelId: CHANNEL_ID, historyLimit: 50 });
  assert.deepEqual(steerBatch.filter((f) => f.type === "channel_history_replay").map((f) => [f.message.sequence, f.deliveryIntent ?? "work", f.interruptRequested, f.steerAllowed]), [
    [18, "work", true, undefined],
    [19, "work", true, true],
    [20, "context", false, undefined],
  ]);

  // Scheduled Auto summons stay context for observers; lifecycle commands stay context.
  const autoCorpus = CORPUS.map((m) => (m.sequence === 18 ? { ...m, body: "@auto audit", metadata: { xmatrixProvenance: "scheduled_automation" } } : m));
  assert.deepEqual(replayIntents(await makePort(17, autoCorpus).join(makeSession("obs"), { type: "join_channel", channelId: CHANNEL_ID, historyLimit: 0 })), ["context", "work", "work"]);
  const cmdBodies = new Map([[16, "/kill all"], [17, "@grok:2:handoff:@opencode"], [18, "@claude:1:stop"], [19, "@claude:1:reborn"]]);
  const cmdCorpus = CORPUS.map((m) => (cmdBodies.has(m.sequence) ? { ...m, body: cmdBodies.get(m.sequence) } : m));
  assert.deepEqual(replayIntents(await makePort(15, cmdCorpus).join(makeSession("reborn"), { type: "join_channel", channelId: CHANNEL_ID, historyLimit: 0 })), ["context", "context", "context", "context", "work"]);

  // Cross-channel relay skips own reply and marks only requester's answer as work.
  const relay = (seq, extra) => ({ ...CORPUS[seq - 1], messageId: `link:${seq}`, metadata: { xmatrixProvenance: "cross_channel_reply", crossChannelReply: { sourceChannelId: "away", sourceMessageId: `r-${seq}`, linkMessageId: "l-1", replierKind: "agent", replierAgentId: "ch:6", ...extra } } });
  const selfSkip = await makePort(18, CORPUS.map((m) => (m.sequence === 19 ? relay(19, { replierInstanceId: "inst-6" }) : m.sequence === 20 ? relay(20, { replierInstanceId: "inst-7" }) : m))).join(makeSession("inst-6"), { type: "join_channel", channelId: CHANNEL_ID, historyLimit: 0 });
  assert.deepEqual(replayedSeqs(selfSkip), [20]);
  const reqOnly = await makePort(18, CORPUS.map((m) => (m.sequence === 19 ? relay(19, { replierInstanceId: "away:3", requesterInstanceId: "inst-6" }) : m.sequence === 20 ? relay(20, { replierInstanceId: "away:3", requesterInstanceId: "inst-7" }) : m))).join(makeSession("inst-6"), { type: "join_channel", channelId: CHANNEL_ID, historyLimit: 0 });
  assert.deepEqual(replayIntents(reqOnly), ["work", "context"]);

  // Connector receipt routes only to retained caller without interrupt.
  const rcpt = { ...CORPUS.at(-1), from: { kind: "app", label: "Gmail", appId: "gmail" }, metadata: { xmatrixProvenance: "system_fact", xmatrixConnectorRequesterInstanceId: "caller" } };
  for (const [id, expected] of [["caller", "work"], ["peer", "context"]]) {
    const b = await makePort(19, [rcpt]).join(makeSession(id), { type: "join_channel", channelId: CHANNEL_ID, historyLimit: 0 });
    assert.deepEqual([replayIntents(b), b.find((f) => f.type === "channel_history_replay").interruptRequested], [[expected], false]);
  }
});

test("join_channel edit catch-up: launch gap, contentRevision skip, clock-skew immunity, pagination, multi-recipient history, and 129/260 launch blocks", async () => {
  // Launch-to-join live-block #1 edit catch-up even when workTarget=none + document window prompt.
  const edited1 = humanEdited("m1-live", 1, "OpenNext 是什么？", "2026-12-14T15:00:36.112Z", { metadata: { xmatrixWorkTargetInstanceId: "none" } });
  const readCalls = [];
  const h1 = new AgentChannelHistory({
    read: async () => ({ messages: [], headSequence: 2, ackedSequence: 0, contentRevision: 3 }),
    readDocumentWindows: async () => new Map([[edited1.messageId, [edited1, { ...CORPUS[1], parentMessageId: edited1.messageId, body: "Prior passage" }]]]),
    readEditedSince: async (q) => { readCalls.push(q); return [{ message: edited1, notifyAgentsMaxVersion: 2 }]; },
    serializeAgent: () => ({ id: "antigravity:1" }),
  });
  const b1 = await h1.join(makeAgSession(), { type: "join_channel", channelId: CHANNEL_ID, historyLimit: 0, afterSequence: 2, afterContentRevision: 2, editedAfter: "2026-12-14T15:00:35.200Z", snapshotFromSequence: 1 });
  assert.equal(readCalls[0].editedAfter, "2026-12-14T15:00:25.200Z");
  assert.match(b1.find((f) => f.type === "channel_message_received").prompt, /Prior passage[\s\S]*under:m1-live/);

  // Unchanged contentRevision skips readEditedSince; legacy CLI falls back to initialJoinSince once and honors initialJoinWatermark.
  let skips = 0;
  const hSkip = new AgentChannelHistory({ read: async () => ({ messages: [], headSequence: 2, ackedSequence: 0, contentRevision: 2 }), readEditedSince: async () => { skips += 1; return []; }, serializeAgent: () => ({ id: "a" }) });
  await hSkip.join(makeSession("fast"), { type: "join_channel", channelId: CHANNEL_ID, historyLimit: 0, afterSequence: 2, afterContentRevision: 2, editedAfter: "2026-12-14T15:00:35.200Z", snapshotFromSequence: 1 });
  assert.equal(skips, 0);

  let legReads = 0;
  const hLeg = new AgentChannelHistory({
    read: async () => ({ messages: [], headSequence: 2, ackedSequence: 0, contentRevision: 3 }),
    readEditedSince: async () => { legReads += 1; return [{ message: humanEdited("m1-leg", 1, "Q?", "2026-12-14T15:00:36.112Z"), notifyAgentsMaxVersion: 2 }]; },
    serializeAgent: () => ({ id: "antigravity:1" }),
  });
  const legS = makeAgSession({ initialJoinSince: "2026-12-14T15:00:35.146Z" });
  const legReq = { type: "join_channel", channelId: CHANNEL_ID, historyLimit: 0, afterSequence: 2 };
  assert.equal((await hLeg.join(legS, legReq)).filter((f) => f.type === "channel_message_received").length, 1);
  assert.equal((await hLeg.join(legS, legReq)).filter((f) => f.type === "channel_message_received").length, 0);
  assert.equal(legReads, 1);
  assert.equal((await hLeg.join(makeAgSession({ initialJoinSince: "2026-12-14T15:00:35.146Z", initialJoinWatermark: { snapshotAt: "2026-12-14T15:00:35.358Z", contentRevision: 2, snapshotFromSequence: 1, editedVersions: { "m1-leg": 2 } } }), legReq)).filter((f) => f.type === "channel_message_received").length, 0);

  // Clock-skew immunity, scope filtering, self-edit skip, wakeEntityVersion, and 2-page continuation.
  const scopeEntries = [
    { message: humanEdited("m1", 1, "skew", "2026-12-14T15:00:35.195Z"), notifyAgentsMaxVersion: 2 },
    { message: humanEdited("m2", 2, "already", "2026-12-14T15:00:34.000Z"), notifyAgentsMaxVersion: 2 },
    { message: humanEdited("m3", 3, "silent", "2026-12-14T15:00:36.000Z"), notifyAgentsMaxVersion: null },
    { message: humanEdited("m4", 4, "@codex:2 check", "2026-12-14T15:00:36.100Z"), notifyAgentsMaxVersion: 2 },
    { message: humanEdited("m5", 5, "@antigravity:1 now", "2026-12-14T15:00:36.200Z"), notifyAgentsMaxVersion: 2 },
    { message: humanEdited("m6", 6, "@antigravity:1 and @codex:2", "2026-12-14T15:00:36.300Z"), notifyAgentsMaxVersion: 2, notifyMentionScope: "@codex:2" },
    { message: { ...humanEdited("m7", 7, "self", "2026-12-14T15:00:36.400Z"), editedBy: { kind: "agent", identityId: "agent:antigravity", instanceId: "antigravity:1", label: "antigravity:1" } }, notifyAgentsMaxVersion: 2 },
    { message: humanEdited("m8", 8, "v3+v4", "2026-12-14T15:00:36.500Z", { entityVersion: 4 }), notifyAgentsMaxVersion: 3, notifyMentionScope: "" },
    { message: humanEdited("m9", 9, "@codex:2 silent", "2026-12-14T15:00:36.600Z", { entityVersion: 3 }), notifyAgentsMaxVersion: 2, notifyMentionScope: "@antigravity:1" },
  ];
  const hScope = new AgentChannelHistory({
    read: async () => ({ messages: [], headSequence: 9, ackedSequence: 0, contentRevision: 10 }),
    readEditedSince: async (q) => (!q.afterEditedAt ? { entries: scopeEntries.slice(0, 5), hasMore: true, nextCursor: { editedAt: "2026-12-14T15:00:36.200Z", sequence: 5 } } : { entries: scopeEntries.slice(5), hasMore: false }),
    serializeAgent: () => ({ id: "antigravity:1" }),
  });
  const bScope = await hScope.join(makeAgSession(), { type: "join_channel", channelId: CHANNEL_ID, historyLimit: 0, afterSequence: 9, afterContentRevision: 5, editedAfter: "2026-12-14T15:00:35.200Z", snapshotFromSequence: 1, editedVersions: { m2: 2 } });
  assert.deepEqual(bScope.filter((f) => f.type === "channel_message_updated").map((f) => f.message.messageId), ["m1", "m3", "m4", "m5", "m6", "m8", "m9"]);
  assert.deepEqual(bScope.filter((f) => f.type === "channel_message_received").map((f) => [f.message.messageId, f.steerAllowed, f.wakeEntityVersion]), [["m1", true, undefined], ["m5", undefined, undefined], ["m8", true, 3], ["m9", undefined, 2]]);

  // 10-page cap sets truncated, withholds serverTime, returns continuation cursor -> page 11 delivers block-501.
  const editedAt = "2026-12-14T15:00:36.000Z";
  const hCap = new AgentChannelHistory({
    read: async () => ({ messages: [], headSequence: 501, ackedSequence: 0, contentRevision: 501 }),
    readEditedSince: async ({ afterSequence = 0, limit }) => {
      const end = Math.min(501, afterSequence + limit);
      return { entries: Array.from({ length: end - afterSequence }, (_, i) => ({ message: humanEdited(`block-${afterSequence + i + 1}`, afterSequence + i + 1, afterSequence + i + 1 === 501 ? "Q?" : "d", editedAt), notifyAgentsMaxVersion: afterSequence + i + 1 === 501 ? 2 : null, notifyMentionScope: "" })), hasMore: end < 501, nextCursor: { editedAt, sequence: end } };
    },
    serializeAgent: () => ({ id: "antigravity:1" }),
  });
  const capReq = { type: "join_channel", channelId: CHANNEL_ID, historyLimit: 0, afterSequence: 501, editedAfter: "2026-12-14T15:00:35.000Z", snapshotFromSequence: 1, afterContentRevision: 0 };
  const capB = await hCap.join(makeAgSession(), capReq);
  assert.deepEqual([capB.observability?.truncated, capB[0].serverTime, capB[0].editCatchupCursor], [true, undefined, { editedAt, sequence: 500 }]);
  const p11 = await hCap.join(makeAgSession(), { ...capReq, editCatchupCursor: capB[0].editCatchupCursor });
  assert.deepEqual(p11.filter((f) => f.type === "channel_message_received").map((f) => f.message.messageId), ["block-501"]);

  // Multi-recipient directed edits: append preserves A's v2, replace cancels A's work while updating passively, per-version editedBy + fallback labels.
  const aBody = "@antigravity:1 review DB";
  const bBody = "@codex:2 review UI";
  const codexS = makeSession("codex:2", { agentId: "codex-agent", agentName: "codex" }, { channelInstanceId: "2" });
  const runMulti = (sess, body, ver, edits, extra = {}, editor) => new AgentChannelHistory({
    read: async () => ({ messages: [], headSequence: 2, ackedSequence: 0, contentRevision: 5 }),
    readEditedSince: async () => ({ entries: [{ message: { ...humanEdited("m-multi", 1, body, editedAt), ...(editor ? { editedBy: editor } : {}), entityVersion: ver }, notifyAgentsMaxVersion: edits.at(-1)?.version ?? null, notifyMentionScope: edits.at(-1)?.mentionScope ?? null, notifyingEdits: edits }], hasMore: false }),
    serializeAgent: (s) => ({ id: s.run.instanceId }),
  }).join(sess, { type: "join_channel", channelId: CHANNEL_ID, historyLimit: 0, afterSequence: 2, editedAfter: "2026-12-14T15:00:35.000Z", snapshotFromSequence: 1, afterContentRevision: 1, ...extra });

  const appendEdits = [
    { version: 2, mentionScope: "@antigravity:1", occurredAt: "2026-12-14T15:00:36.000Z", body: aBody, bodyHash: "h2" },
    { version: 3, mentionScope: "@codex:2", occurredAt: editedAt, body: `${aBody} ${bBody}`, bodyHash: "h3" },
  ];
  const replaceEdits = [appendEdits[0], { version: 3, mentionScope: "@codex:2", occurredAt: editedAt, body: bBody, bodyHash: "h3b" }];
  const appA = (await runMulti(makeAgSession(), `${aBody} ${bBody}`, 3, appendEdits)).filter((f) => f.type === "channel_message_received");
  assert.deepEqual([appA[0].message.entityVersion, appA[0].message.bodyHash], [2, "h2"]);
  assert.equal((await runMulti(makeAgSession(), `${aBody} ${bBody}`, 3, appendEdits, { editedVersions: { "m-multi": 2 } })).filter((f) => f.type === "channel_message_received").length, 0);
  assert.equal((await runMulti(codexS, `${aBody} ${bBody}`, 3, appendEdits)).filter((f) => f.type === "channel_message_received")[0].message.entityVersion, 3);
  const repA = await runMulti(makeAgSession(), bBody, 3, replaceEdits);
  assert.deepEqual([repA.filter((f) => f.type === "channel_message_updated").length, repA.filter((f) => f.type === "channel_message_received").length], [2, 0]);
  const legBatch = await runMulti(makeAgSession(), "c.", 3, [
    { version: 2, mentionScope: "", occurredAt: "2026-12-14T15:00:36.000Z", body: "c", editedBy: { kind: "user", userId: "user-1" } },
    { version: 3, mentionScope: "", occurredAt: editedAt, body: "c.", editedBy: { kind: "user", userId: "user-2", name: "Alice" } },
  ], {}, { kind: "user", id: "user-2", name: "Alice" });
  assert.deepEqual(legBatch.filter((f) => f.type === "channel_message_received").map((f) => f.message.editedBy.label), ["Daniel", "Alice"]);

  // Launch context with 129 / 260 edited blocks does not re-wake on block 1.
  for (const total of [129, 260]) {
    const msgs = Array.from({ length: total }, (_, i) => humanEdited(`m${i + 1}`, i + 1, i ? "note" : "Already shown?", i ? "2026-12-14T15:00:34.000Z" : "2026-12-14T15:00:35.000Z"));
    const snap = renderLaunchContext({ channelId: CHANNEL_ID, messages: msgs, complete: true, readAt: "2026-12-14T15:00:36.000Z" });
    const h = new AgentChannelHistory({
      read: async () => ({ messages: [], headSequence: total, ackedSequence: 0, contentRevision: total + 1 }),
      readEditedSince: async () => ({ entries: [{ message: msgs[0], notifyAgentsMaxVersion: 2, notifyMentionScope: "" }], hasMore: false }),
      serializeAgent: () => ({ id: "antigravity:1" }),
    });
    const b = await h.join(makeAgSession(), { type: "join_channel", channelId: CHANNEL_ID, historyLimit: 0, afterSequence: snap.throughSequence, editedAfter: "2026-12-14T15:00:36.000Z", afterContentRevision: total, snapshotFromSequence: snap.snapshotFromSequence, editedVersions: snap.editedVersions });
    assert.deepEqual(b.filter((f) => f.type === "channel_message_received"), []);
  }
});

test("agent inbox isolation, document projection filtering, PostgresAgentInboxRepository, and deliverAgentInboxWake", async () => {
  const notice = { xmatrixProvenance: "system_fact", xmatrixSystemNotice: true };
  const specs = [
    ["page", "Co-writing", { appMetadata: { ...notice, xmatrixPageCoWrite: { version: 1, active: true, pageId: "p", spaceId: "sp-1" } } }, { wakeKind: "page-co-write", targetInstanceId: null, sourceBlockId: null }],
    ["end", "Finished", { appMetadata: { ...notice, xmatrixRequesterInstanceId: "ins-7", xmatrixNornEndWake: { programId: "norn-ask:1" } } }, { wakeKind: "norn-end-wake", targetInstanceId: "ins-7", sourceBlockId: null }],
    ["switch-1", "resume", { appMetadata: { ...notice, sourceMessageId: "ctrl-1", xmatrixSwitchContinuation: { version: 1, instanceId: "ins-1", requestIds: ["r1"] } } }, { wakeKind: "switch-continuation", targetInstanceId: "ins-1", sourceBlockId: "ctrl-1" }],
    ["retry-1", "retry", { replyToMessageId: "src-1", appMetadata: { ...notice, xmatrixTurnRetry: { version: 1, state: "issued", instanceId: "ins-2", runId: "r", ownerUserId: "u", expiresAt: Date.now() + 60_000 } } }, { wakeKind: "capacity-retry", targetInstanceId: "ins-2", sourceBlockId: "src-1" }],
    ["settings", "in", { replyToMessageId: "card-1", appMetadata: { ...notice, xmatrixQuiet: true, xmatrixRequesterInstanceId: "ins-3", xmatrixSettingsReady: { cardMessageId: "card-1", settings: ["secret:KEY"] } } }, { wakeKind: "settings-ready", targetInstanceId: "ins-3", sourceBlockId: "card-1" }],
    ["collab", "@codex:1 /goal ship", { appMetadata: { xmatrixQuiet: true, xmatrixCollaboratorGoalSync: true, xmatrixRequesterInstanceId: "ins-5", target: "codex:1", goal: "ship" } }, { wakeKind: "collaborator-goal-sync", targetInstanceId: "ins-5", sourceBlockId: null }],
    ["receipt", "done", { replyToMessageId: "cmd-1", appMetadata: { xmatrixProvenance: "system_fact", xmatrixConnectorRequesterInstanceId: "ins-4", xmatrixConnectorReceiptWake: { version: 1, commandMessageId: "cmd-1", receiptId: "r-1" } } }, { wakeKind: "connector-receipt-wake", targetInstanceId: "ins-4", sourceBlockId: "cmd-1" }],
    ["comment", "Doc comment", { replyToMessageId: "blk-1", appMetadata: { xmatrixProvenance: "system_fact", xmatrixDocumentCommentWake: { version: 1, commentId: "t1", targetInstanceId: "ins-6", anchorBlockId: "blk-1" }, xmatrixDocumentCommentFrom: { kind: "user", label: "Daniel", userId: "u-1", email: "" }, xmatrixDocumentCommentDelivery: { interruptRequested: false, steerAllowed: true } } }, { wakeKind: "document-comment", targetInstanceId: "ins-6", sourceBlockId: "blk-1" }],
  ];
  for (const [id, body, residual, expected] of specs) {
    assert.deepEqual(extractAgentInboxWakeSpec({ metadata: residual.appMetadata, replyToMessageId: residual.replyToMessageId }), expected);
    const frame = agentInboxFrame({ ...expected, inboxId: `instruction:${id}`, channelId: "ch-1", body, payload: residual.appMetadata, createdAt: new Date(0).toISOString() });
    const recipient = { run: { instanceId: expected.targetInstanceId, runId: "r" }, principal: { ownerUserId: "u" } };
    const caps = expected.wakeKind === "document-comment" ? ["agent_inbox_frame", "agent_inbox_instructions_v1", "agent_inbox_document_comment_v1"] : ["agent_inbox_frame", "agent_inbox_instructions_v1"];
    assert.equal(inboxDelivery(frame, caps, recipient).type, "agent_inbox_wake");
    const compat = inboxDelivery(frame, expected.wakeKind === "document-comment" ? ["agent_inbox_frame", "agent_inbox_instructions_v1"] : ["agent_inbox_frame"], recipient);
    assert.deepEqual([compat.type, legacyInboxAck(compat.message)], ["channel_message_received", true]);
  }
  assert.deepEqual([extractAgentInboxWakeSpec({ metadata: { kind: QUESTIONNAIRE_ANSWER_KIND } }), legacyInboxAck({ messageId: "ordinary", sequence: 1 })], [undefined, false]);

  // PostgresAgentInboxRepository enqueue/list/acknowledge.
  const qNames = [];
  const repo = new PostgresAgentInboxRepository({
    async transaction(_m, fn) {
      return fn({
        async query(q) {
          qNames.push(q.name);
          if (q.name === "agent_inbox_list_pending_v3") return [{ space_id: "sp-1", channel_id: "ch-1", inbox_id: "wake-1", target_instance_id: "ins-1", wake_kind: "settings-ready", source_block_id: "card-1", body: "ready", payload_json: { ok: true }, created_at: "2026-12-18T20:00:00.000Z", acknowledged_at: null }];
          return [{ inbox_id: q.values[2] }];
        },
      });
    },
  });
  assert.equal((await repo.enqueue({ requestId: "r1", spaceId: "sp-1", channelId: "ch-1", inboxId: "wake-1", targetInstanceId: "ins-1", wakeKind: "settings-ready", sourceBlockId: "card-1", body: "ready", payload: { ok: true } })).inserted, true);
  assert.equal((await repo.listPendingForInstance({ requestId: "r2", spaceId: "sp-1", channelId: "ch-1", instanceId: "ins-1", wakeKind: "settings-ready" })).length, 1);
  assert.equal(await repo.acknowledge({ requestId: "r3", spaceId: "sp-1", channelId: "ch-1", inboxId: "wake-1", instanceId: "ins-1", wakeKind: "settings-ready" }), true);
  assert.deepEqual(qNames, ["agent_inbox_enqueue_v1", "agent_inbox_list_pending_v3", "agent_inbox_acknowledge_v3"]);

  // Non-document runtime records excluded from document projection & HumanRuntimeTransport.
  const runtimeRecords = [
    { messageId: "norn-ask:1", body: "ask", metadata: {} },
    { messageId: "norn-end:norn-ask:1", body: "end", metadata: {} },
    { messageId: "settings-ready:c1", body: "in", metadata: { xmatrixSystemNotice: true, xmatrixQuiet: true, xmatrixSettingsReady: { cardMessageId: "c1" } } },
    { messageId: "collab-goal:1", body: "/goal", metadata: { xmatrixCollaboratorGoalSync: true } },
    { messageId: "norn-harness-answer:rq-1", body: "allow", metadata: { kind: QUESTIONNAIRE_ANSWER_KIND, questionnaireMessageId: "c1", xmatrixQuestionnaireInstanceId: "ins-5", requestKey: "rq-1", answers: { q1: ["allow"] } } },
    { messageId: "questionnaire-withdrawn:q1", body: "withdrew", metadata: { xmatrixSystemNotice: true, xmatrixQuestionnaireState: { messageId: "q1", state: "cancelled" } } },
  ];
  for (const r of runtimeRecords) assert.deepEqual([isNonDocumentRuntimeRecord(r), isVisibleDocumentChunk(r)], [true, false]);
  assert.deepEqual(projectChannelDocumentWindow("ch-1", [{ messageId: "b-1", sequence: 1, position: "a0", body: "One" }, ...runtimeRecords.map((r, i) => ({ ...r, sequence: i + 2, position: `a${i + 1}` })), { messageId: "b-2", sequence: 10, position: "a9", body: "Two" }], false).chunks.map((c) => c.chunkId), ["b-1", "b-2"]);

  const ws = new FakeSocket();
  const hPort = new HumanRuntimeTransport({
    authenticate: async (m) => ({ user: { id: "u1", name: "D", email: "u1@t" }, connected: { type: "human_connected", requestId: m.requestId, user: { id: "u1", name: "D", email: "u1@t" }, spaces: [] } }),
    focusChannel: async () => undefined,
    disconnected: async () => {},
  });
  hPort.accept(ws);
  await hPort.handleFrame(ws, JSON.stringify({ type: "human_connect", token: "t", requestId: "r1", device: { client: "desktop", platform: "macos", version: "5.0.2", protocolVersion: 2 } }));
  ws.sent.length = 0;
  for (const r of runtimeRecords) {
    assert.deepEqual(hPort.deliverChannelMessage({ channelId: "ch-1", messageId: r.messageId, sequence: 5, body: r.body, sentAt: "2026-12-18T20:00:00.000Z", from: { identityId: "user:u1", kind: "user", label: "x", userId: "u1", email: "u1@t" }, metadata: r.metadata, recipientUserIds: ["u1"] }), { matched: 0, delivered: 0 });
  }
  assert.deepEqual(hPort.deliverChannelMessage({ channelId: "ch-1", messageId: "b-1", sequence: 6, body: "Visible", sentAt: "2026-12-18T20:00:01.000Z", from: { identityId: "user:u1", kind: "user", label: "D", userId: "u1", email: "u1@t" }, recipientUserIds: ["u1"] }), { matched: 1, delivered: 1 });
  await hPort.handleClose(ws);

  const wake = { type: "agent_inbox_wake", channelId: "ch-1", inboxId: "q:c1", wakeKind: "questionnaire-answer", sourceBlockId: "c1", payload: { kind: QUESTIONNAIRE_ANSWER_KIND } };
  assert.deepEqual(await deliverAgentInboxWake({}, { channelId: "ch-1", instanceId: "ins-1", wake }, { cells: [{ async fetch(req) { assert.equal(req.url, "https://relay-runtime.internal/internal/product-agent/agent-inbox-wake"); return Response.json({ delivered: true, unsupported: false }); } }] }), { delivered: true, unsupported: false });
  assert.deepEqual(await deliverAgentInboxWake({}, { channelId: "ch-1", instanceId: "ins-1", wake }, { cells: [{ async fetch() { return Response.json({ delivered: false, unsupported: true }); } }] }), { delivered: false, unsupported: true });
});

test("agent turn message rendering, inline comments, document windows, and turn retry policy/delivery", async () => {
  const AT = "2026-10-25T22:00:00.000Z";
  const base = { messageId: "m1", channelId: "c1", sentAt: AT, body: "  hello  ", from: { kind: "user", label: "Ann" } };

  assert.equal(renderAgentTurnMessage(base, {}, AT), `xMatrix channel c1 messageId=m1 deliveredAt=${AT} from Ann [user]:hello`);
  assert.equal(renderAgentTurnMessage({ ...base, replyToMessageId: "p1", replyTo: { messageId: "p1", sentAt: AT, bodyPreview: "secret" } }, { agentId: "a1" }, AT), `xMatrix channel c1 messageId=m1 replyToMessageId=p1 deliveredAt=${AT} from Ann [user]:hello`);
  assert.match(renderAgentTurnMessage({ ...base, body: "", attachments: [{ id: "a", kind: "image", name: "shot.png", mimeType: "image/png", size: 9, url: "https://x/a" }, { id: "b", kind: "", name: "notes.md", mimeType: "text/markdown", size: 3 }] }, {}, AT), /:Attachments:\n- image shot\.png at https:\/\/x\/a \(9 bytes, image\/png\)\n- file notes\.md \(3 bytes, text\/markdown\)$/);
  assert.match(renderAgentTurnMessage({ ...base, from: { kind: "agent", label: "codex:1", originChannelId: "c9" } }, {}, AT), /from codex:1 \[agent\] via Channel c9:hello$/);
  assert.match(renderAgentTurnMessage({ ...base, metadata: { xmatrixProvenance: "cross_channel_reply", crossChannelReply: { sourceChannelId: "c7", sourceMessageId: "q1", replierKind: "agent" } } }, {}, AT), /replying in Channel c7 to a cross-Channel request.*replying to messageId=q1\):hello$/);
  assert.match(renderAgentTurnMessage({ ...base, body: "what?", metadata: { browserPage: { title: "Pool\n sizing", href: "https://docs.example.test/pool" } } }, {}, AT), /Viewing in Chrome: Pool sizing <https:\/\/docs\.example\.test\/pool>/);
  assert.ok(!renderAgentTurnMessage({ ...base, metadata: { browserPage: { title: "x", href: "file:///etc/passwd" } } }, {}, AT).includes("Viewing in Chrome"));
  assert.match(renderAgentTurnMessage({ ...base, afterMessageId: "m0", parentMessageId: "p0" }, {}, AT), /afterMessageId=m0 parentMessageId=p0[\s\S]*after:m1/);
  assert.equal(renderAgentTurnMessage({ ...base, sequence: 19, messageId: "norn-end:norn-ask:1", replyToMessageId: "norn-ask:1", from: { kind: "system", label: "xMatrix" }, body: "Yes" }, {}, AT), `xMatrix channel c1 #19 messageId=norn-end:norn-ask:1 replyToMessageId=norn-ask:1 deliveredAt=${AT} from xMatrix [system]:Yes`);

  // Edited block downstream text + summon sibling anchor + follow-up frontier + inline comments & loadDocumentWindows.
  const edText = renderAgentTurnMessage({ ...base, messageId: "m2", sequence: 2, position: "0002", entityVersion: 2, body: "rev" }, {
    document: [{ ...base, messageId: "m1", sequence: 1, position: "0001", body: "U".repeat(260) + " UP_TAIL" }, { ...base, messageId: "m2", sequence: 2, position: "0002", entityVersion: 2, body: "rev" }, { ...base, messageId: "m3", sequence: 3, position: "0003", body: "D".repeat(320) + " DOWN_END" }],
  }, AT);
  assert.ok(!edText.includes("UP_TAIL") && edText.includes("DOWN_END"));
  const sumText = renderAgentTurnMessage({ ...base, messageId: "m1", sequence: 1, position: "0001", entityVersion: 2, body: "ed" }, { document: [{ ...base, messageId: "m1", sequence: 1, position: "0001", entityVersion: 2, body: "ed" }, { ...base, messageId: "xmatrix-summon:m1", sequence: 2, position: "0002", afterMessageId: "m1", body: "@codex" }] }, AT);
  assert.match(sumText, /under:xmatrix-summon:m1/u);
  assert.match(renderAgentTurnMessage({ ...base, messageId: "m4", sequence: 4, entityVersion: 1, body: "fb" }, {}, AT), /do not back-patch new progress into an older block/u);

  const target = { ...base, messageId: "b10", sequence: 10, position: "0010", body: "Target quote" };
  const cRoot = { ...base, messageId: "c11", sequence: 11, position: "0011", parentMessageId: "b10", entityVersion: 1, body: "```comment\ntarget: b10\nquote: Target quote\n```\nQuestion" };
  const cReply = { ...base, messageId: "r12", sequence: 12, position: "0012", parentMessageId: "b10", afterMessageId: "c11", entityVersion: 1, body: "More?" };
  for (const p of [renderAgentTurnMessage(cRoot, {}, AT), renderAgentTurnMessage(cReply, { document: [target, cRoot, cReply] }, AT)]) {
    assert.match(p, /ALWAYS reply inside the original comment thread using `⟦doc comment reply:c11⟧`/u);
    assert.match(p, /⟦doc patch:b10⟧[\s\S]*⟦doc comment resolve:c11⟧/u);
  }
  const childC = { ...base, messageId: "c3", sequence: 3, position: "0003", parentMessageId: "p1", afterMessageId: "b2", entityVersion: 2, body: "```comment\ntarget: b2\nquote: Child\n```\nAdd" };
  assert.match(renderAgentTurnMessage(childC, { document: [{ ...base, messageId: "p1", sequence: 1, position: "0001" }, { ...base, messageId: "b2", sequence: 2, position: "0002", parentMessageId: "p1" }, childC] }, AT), /⟦doc after:b2⟧/u);
  assert.deepEqual([needsDocumentWindow({ body: "plain", entityVersion: 1 }), needsDocumentWindow({ body: "ed", entityVersion: 2 }), needsDocumentWindow({ body: "r", parentMessageId: "b10", afterMessageId: "c11", entityVersion: 1 }), needsDocumentWindow({ body: "d", parentMessageId: "b10", deletedAt: AT })], [false, true, true, false]);
  const loaded = await loadDocumentWindows(async () => new Map([["r12", [cRoot, cReply]]]), "c1", "a1", ["r12"]);
  assert.equal(loaded.get("r12")[1].afterMessageId, "c11");

  // Turn retry policy (5/15/30s budget, ineligible/unsafe, permit check, terminal actions, mention escaping) & delivery scoping.
  const fail = (turn, extra = {}) => ({ type: "agent_turn_retry", action: "failed", operationId: "op", requestId: `r-${turn}`, threadId: "t", turnId: turn, safeToContinue: true, errorMessage: "Selected model is at capacity.", ...extra });
  let state; let now = 1_000;
  for (const [idx, delay] of [5_000, 15_000, 30_000].entries()) {
    const prev = state;
    state = advanceTurnRetry(state, fail(`t-${idx}`, { attempt: 100, delayMs: 0, ...(prev ? { attemptToken: prev.attemptToken } : {}) }), now, `p-${idx}`);
    assert.deepEqual([state.attempt, state.dueAt], [idx + 1, now + delay]);
    assert.strictEqual(advanceTurnRetry(state, fail(`t-${idx}`), now + 1, "other"), state);
    now = state.dueAt;
    state = parseHubTurnRetry(JSON.parse(JSON.stringify({ ...state, state: "issued", notice: "" })));
  }
  assert.equal(advanceTurnRetry(state, fail("last", { attemptToken: state.attemptToken }), now, "u").state, "exhausted");
  for (const msg of ["Usage limit exceeded", "Unauthorized", "Request interrupted", "Unrelated"]) {
    assert.deepEqual([advanceTurnRetry(undefined, fail("t", { errorMessage: msg }), 1_000, "p").state, advanceTurnRetry(undefined, fail("t", { errorMessage: msg }), 1_000, "p").notice], ["ineligible", ""]);
  }
  const unsafe = advanceTurnRetry(undefined, fail("t", { safeToContinue: false, errorMessage: "Selected model is at capacity.\nAsk @auto ＠codex:2" }), 1_000, "p");
  assert.doesNotMatch(turnRetryNotice({ ...unsafe, agentLabel: "@auto\nlaunch:force" }), /[@＠`\n]/u);
  const w = advanceTurnRetry(undefined, fail("t"), 1_000, "permit");
  assert.throws(() => advanceTurnRetry({ ...w, state: "issued" }, fail("n", { attemptToken: "wrong" }), 6_000, "n"));
  for (const action of ["cancelled", "completed"]) {
    const term = advanceTurnRetry(w, { operationId: "op", action }, 2_000, "u");
    assert.strictEqual(advanceTurnRetry(term, fail("t"), 3_000, "n"), term);
  }

  const retryT = new AgentInstanceRuntimeTransport({});
  const retryS = new FakeSocket();
  retryT.rehydrate(retryS, agentInstanceAttachment({ session: { clientCapabilities: ["agent_turn_retry", "agent_inbox_instructions_v1"] } }));
  const rIn = { ownerUserId: "user-1", runId: "run-1", instanceId: "instance-1", channelId: "channel-1", message: { type: "agent_turn_retry_decision", requestId: "r", operationId: "o", threadId: "t", turnId: "t", attemptToken: "p", action: "stop", reason: "cancelled" } };
  for (const k of ["ownerUserId", "runId", "instanceId", "channelId"]) assert.equal(retryT.deliverTurnRetry({ ...rIn, [k]: "foreign" }), false);
  assert.equal(retryT.deliverTurnRetry({ ...rIn, message: { ...rIn.message, action: "retry", input: "hidden" } }), false);
  assert.equal(retryT.deliverTurnRetry(rIn), true);
  const sendInbox = (ov) => retryT.deliverAgentInboxWake({ instanceId: "instance-1", channelId: "channel-1", wake: { type: "agent_inbox_wake", channelId: "channel-1", inboxId: "instruction:capacity-retry:t", wakeKind: "capacity-retry", payload: { body: "go", sentAt: new Date().toISOString(), metadata: { xmatrixTurnRetry: { instanceId: "instance-1", runId: "run-1", ownerUserId: "user-1", expiresAt: Date.now() + 60_000, ...ov } } } } });
  for (const ov of [{ runId: "old" }, { ownerUserId: "foreign" }, { instanceId: "other" }, { expiresAt: 1 }]) assert.equal(sendInbox(ov).delivered, false);
  assert.equal(sendInbox({}).delivered, true);
});
