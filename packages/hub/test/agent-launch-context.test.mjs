import assert from "node:assert/strict";
import { test } from "node:test";
import { MessageAuthorityError } from "@xmatrix/db";
import { commandResultOf, mergeCommandResults, SYSTEM_ANNOTATION_AUTHOR } from "@xmatrix/protocol";
import {
  agentInstanceRequiredMessage,
  channelPeerInstances,
  readLaunchContext,
  relativeAge,
  renderLaunchContext,
  renderLinkedPages,
} from "../src/agent-launch-context.ts";
import { recordProblemHandoffForInstance, recordRepeatedAgentProblem, updateAgentProblem } from "../src/agent-problem-notice.ts";
import { classifyUsageLimitHandoffOutcome } from "../src/runtime-transport/postgres-agent-instance-port.ts";
import { signedOutTurn } from "../src/agent-signed-out-turn.ts";
import { machineRunFailureNoticeCommand, signedOutStartNoticeCommand } from "../src/machine-run-failure-notice.ts";
import { appendNoticeWithReplyFallback, stalledTurnNotice } from "../src/runtime-transport/agent-stalled-turn-notice.ts";
import {
  agentTurnFailureAppendCommand,
  shouldPersistAgentTurnFailureNotice,
} from "../src/runtime-transport/agent-turn-failure-notice.ts";
import { usageLimitHandoffTarget } from "../src/runtime-transport/agent-usage-limit-handoff.ts";
import { messageCall } from "../src/runtime-transport/runtime-messages.ts";
import { RuntimeAuthorityOperationError } from "../src/runtime-transport/runtime-operation-failure.ts";
import { channelInstanceSession, recordingAgentInstancePort } from "./support/agent-instance-port.mjs";
import { capturingConsole } from "./support/capturing-console.mjs";

const READ_AT = "2026-09-18T20:28:34Z";
const msg = (id, seq, label, body, extra = {}) => ({
  messageId: id, channelId: "c1", sequence: seq, from: { kind: "user", label }, body,
  sentAt: `2026-09-18T20:${String(seq).padStart(2, "0")}:00Z`, ...extra,
});

test("launch context rendering, pagination, linked pages, peer hints, watermarks, and inline comment windows", async () => {
  // Oldest-first transcript omits summon, includes relative ages, replies, folded activities, recalls, attachments, Chrome metadata, skips work activity.
  const ctx = renderLaunchContext({
    channelId: "c1", complete: true, readAt: READ_AT, startedForId: "m7",
    messages: [
      msg("m2", 2, "Bob", "answer", { replyToMessageId: "m1" }),
      msg("m1", 1, "Ann", "first", { metadata: { browserPage: { title: "Profile  Page", href: "https://example.test/p" } } }),
      msg("m3", 3, "claude", "↗ Opened", { from: { kind: "agent", label: "claude" }, metadata: { xmatrixProvenance: "activity", xmatrixActivity: { kind: "pull_request", url: "https://github.com/o/r/pull/7", repository: "o/r", number: 7 } } }),
      msg("m4", 4, "Ann", "secret", { recalledAt: "2026-09-18T20:05:00Z", metadata: { browserPage: { title: "S", href: "https://example.test/s" } } }),
      msg("m5", 5, "Ann", "", { attachments: [{ id: "a", kind: "image", name: "shot.png", mimeType: "image/png", size: 12 }] }),
      msg("w6", 6, "claude", "Worked for 12s", { from: { kind: "agent", label: "claude" }, metadata: { xmatrixProvenance: "activity", xmatrixActivity: { kind: "work", startedAt: "2026-09-18T20:01:00Z", endedAt: "2026-12-01T20:01:12Z", steps: [] } } }),
      msg("m7", 7, "Ann", "summon text"),
    ],
  });
  assert.ok(ctx.text.indexOf("first") < ctx.text.indexOf("answer") && !ctx.text.includes("summon text") && !ctx.text.includes("secret") && !ctx.text.includes("Worked for 12s"));
  assert.ok(ctx.text.includes("[blockId=m2] [replyToBlockId=m1]:") && ctx.text.includes("▸ ↗ Opened pull request o/r#7") && !ctx.text.includes("(recalled)") && !ctx.text.includes("[blockId=m4]") && ctx.text.includes("Viewing in Chrome: Profile Page <https://example.test/p>"));
  assert.deepEqual([ctx.throughSequence, ctx.startedFor.messageId], [7, "m7"]);
  assert.equal(renderLaunchContext({ channelId: "c1", complete: true, readAt: READ_AT, startedForId: "m1", messages: [msg("m1", 1, "Ann", "go")] }).text, undefined);

  // Relative ages, oversized About, typed coWrite (ignoring forged user instruction).
  assert.deepEqual([relativeAge("2026-09-18T20:28:00Z", READ_AT), relativeAge("2026-09-18T20:24:45Z", READ_AT), relativeAge("2026-09-18T18:00:00Z", READ_AT), relativeAge("2026-09-15T20:00:00Z", READ_AT), relativeAge("bad", READ_AT)], ["just now", "3m ago", "2h ago", "3d ago", undefined]);
  const ten = Array.from({ length: 10 }, (_, i) => msg(`m${i}`, i + 1, "Ann", "x".repeat(100)));
  assert.ok(!renderLaunchContext({ channelId: "c1", complete: true, readAt: READ_AT, messages: ten, about: { summary: "Hidden" } }).text.includes("Hidden"));
  const cut = renderLaunchContext({ channelId: "c1", complete: true, readAt: READ_AT, messages: ten, maxChars: 500, about: { summary: "Moved <PR>.", summarySource: { author: { kind: "task", agentName: "codex" }, generatedAt: "2026-09-18T20:00:00Z", throughSequence: 4 } } });
  assert.ok(cut.text.includes("Moved &lt;PR>.") && cut.text.includes("[blockId=m9]") && !cut.text.includes("[blockId=m6]"));
  const cw = (id, seq, active, from = { kind: "system", label: "xMatrix" }) => msg(id, seq, "xMatrix", "cw", { from, metadata: { xmatrixProvenance: "system_fact", xmatrixSystemNotice: true, xmatrixPageCoWrite: { version: 1, spaceId: "s", pageId: "p", active } } });
  assert.deepEqual(renderLaunchContext({ channelId: "c1", complete: true, readAt: READ_AT, messages: [cw("m1", 1, true), cw("m2", 2, false), cw("m3", 3, true, { kind: "user", label: "Eve" })] }).coWrite, { version: 1, spaceId: "s", pageId: "p", active: false });

  // readLaunchContext: stops once budget spent, reads About only on cut, linked pages & readOnlyPageIds, peer hints, watermark, restart window & comment window.
  const all = Array.from({ length: 450 }, (_, i) => msg(`m${i}`, i + 1, "Ann", "y".repeat(500)));
  let aboutReads = 0;
  const paged = await readLaunchContext({ channelId: "c1", readAt: READ_AT, history: async ({ limit }) => ({ messages: all.slice(-limit), hasMore: true }), about: async () => { aboutReads += 1; return { summary: "About." }; } });
  assert.deepEqual([aboutReads, paged.text.includes("Summary (derived;")], [1, true]);

  const pages = [{ pageId: "p1", title: "Plan", headRevision: 4, body: "# Plan\n\nthe plan\n" }, { pageId: "p2", title: "Huge", headRevision: 9, body: "z".repeat(500), summary: { text: "Ten rivals", revision: 9, at: READ_AT } }];
  assert.ok(renderLinkedPages(pages, 300).includes("`xmatrix page read p2`") && !renderLinkedPages(pages, 300).includes("zzz"));
  const lpCtx = await readLaunchContext({ channelId: "c1", readAt: READ_AT, startedForId: "m1", history: async () => ({ messages: [msg("m1", 1, "Ann", "go")], hasMore: false }), about: async () => null, pages: async () => ({ pages, readOnlyPageIds: ["p2"] }) });
  assert.ok(lpCtx.text.includes("the plan") && !lpCtx.text.includes("zzz"));

  const peerRec = (ord, name, h, ov = {}) => ({ id: `c1:${ord}`, channelId: "c1", channelInstanceId: String(ord), agentName: name, label: name, status: "online", connectedAt: READ_AT, lastSeenAt: READ_AT, registration: { ownerUserId: "u1", machineId: "m1", harness: h }, revision: { version: 1, sequence: 0 }, ...ov });
  const peers = channelPeerInstances([peerRec(1, "codex", "codex"), peerRec(3, "claude", "claude", { status: "offline", rest: "sleeping" }), peerRec(2, "cursor", "cursor", { status: "offline", rest: "waking" }), peerRec(4, "stopped", "gemini", { status: "offline" })], "c1:1");
  assert.deepEqual(peers.map((p) => [p.address, p.state]), [["@cursor:2", "waking"], ["@claude:3", "sleeping"]]);
  assert.match(agentInstanceRequiredMessage([{ text: "@cursor" }], peers), /Already in this Channel: @cursor:2\./);
  assert.match(agentInstanceRequiredMessage([{ text: "@codex" }], peers), /No @codex Instance is in this Channel\./);

  const wmCtx = await readLaunchContext({ channelId: "c1", readAt: READ_AT, startedForId: "xmatrix-summon:m1", history: async () => ({ messages: [msg("m1", 1, "D", "draft", { entityVersion: 1 }), msg("m2", 2, "D", "rev", { entityVersion: 3, editedAt: READ_AT }), msg("xmatrix-summon:m1", 3, "x", "@ag", { from: { kind: "system", label: "x" } })], hasMore: false, contentRevision: 5 }), about: async () => null });
  assert.deepEqual([wmCtx.throughSequence, wmCtx.contentRevision, wmCtx.snapshotFromSequence, wmCtx.editedVersions], [3, 5, 1, { m2: 3 }]);
  assert.match(wmCtx.startedForPrompt, /from D \[user\]:draft[\s\S]*under:xmatrix-summon:m1/);
  assert.ok(!wmCtx.text.includes("[blockId=m1]"));

  // First-message auto-summon carries the Flow's actual body & attachments directly into turn 1 (without edit-diff wording or duplicate history).
  const firstWithShot = msg("m1", 1, "Daniel", "summary missing", {
    entityVersion: 2, editedAt: READ_AT,
    attachments: [{ id: "att-1", kind: "image", name: "shot.png", mimeType: "image/png", size: 123 }],
  });
  const firstSummon = msg("xmatrix-summon:m1", 2, "Daniel", "@opencode machine:test-box", { afterMessageId: "m1" });
  const summonCtx = renderLaunchContext({ channelId: "c1", complete: true, readAt: READ_AT, startedForId: "xmatrix-summon:m1", messages: [firstWithShot, firstSummon] });
  assert.equal(summonCtx.text, undefined);
  assert.deepEqual(summonCtx.editedVersions, { m1: 2 });
  assert.equal(summonCtx.startedFor.body, "@opencode machine:test-box");
  assert.deepEqual(summonCtx.startedFor.attachments, [{ id: "att-1", kind: "image", name: "shot.png", mimeType: "image/png", size: 123, channelId: "c1", messageId: "m1" }]);
  assert.match(summonCtx.startedForPrompt, /from Daniel \[user\]:summary missing[\s\S]*Attachments:\n- image shot\.png[\s\S]*under:xmatrix-summon:m1/);
  assert.doesNotMatch(summonCtx.startedForPrompt, /changed v2/);
  const recalledSummonCtx = renderLaunchContext({ channelId: "c1", complete: true, readAt: READ_AT, startedForId: "xmatrix-summon:m1", messages: [{ ...firstWithShot, recalledAt: READ_AT }, firstSummon] });
  assert.equal(recalledSummonCtx.startedFor.attachments, undefined);
  assert.match(recalledSummonCtx.startedForPrompt, /@opencode machine:test-box/);

  const early = msg("early", 1, "Ana", "Changed", { entityVersion: 3, parentMessageId: "root" });
  const restartCtx = await readLaunchContext({ channelId: "c1", startedForId: "early", readAt: READ_AT, history: async () => ({ messages: [msg("later", 320, "Bob", "X".repeat(200_000))], hasMore: true }), about: async () => null, documentWindow: async () => [early, msg("adj", 2, "Bo", "Existing")] });
  assert.deepEqual([restartCtx.throughSequence, restartCtx.snapshotFromSequence], [320, 320]);
  assert.match(restartCtx.startedForPrompt, /Existing[\s\S]*after:early/);

  const cTarget = msg("b10", 10, "A", "quote");
  const cRoot = msg("c11", 11, "D", "```comment\ntarget: b10\nquote: quote\n```\nwhy", { parentMessageId: "b10" });
  const cReply = msg("r12", 12, "D", "examples?", { parentMessageId: "b10", afterMessageId: "c11" });
  const commentCtx = await readLaunchContext({ channelId: "c1", startedForId: "r12", readAt: READ_AT, history: async () => ({ messages: [cTarget, cRoot, cReply], hasMore: false }), about: async () => null, documentWindow: async () => [cTarget, cRoot, cReply] });
  assert.match(commentCtx.startedForPrompt, /inline comment #11 \(c11\) on block #10 \(b10\)[\s\S]*⟦doc patch:b10⟧/);
});

test("repeated problem notices, turn-failure notices, signed-out turns, and stalled turns with trace settlement", async () => {
  // Turn failure append commands: HTTP evidence, background_tasks_interrupted, signed_out metadata.
  assert.deepEqual([shouldPersistAgentTurnFailureNotice({ layer: "application", status: "failed", reason: "turn_failed" }), shouldPersistAgentTurnFailureNotice({ layer: "transport", status: "reconnecting", reason: "websocket_closed" }), shouldPersistAgentTurnFailureNotice({ layer: "application", status: "blocked", reason: "background_tasks_interrupted" })], [true, false, true]);
  const fBase = { runId: "run-1", instanceId: "instance-1", executionKey: "exec-1", agentId: "agent-1", agentName: "opencode", ownerUserId: "owner", channelId: "channel", senderSnapshot: { model: "m" }, machineId: "machine", ownerEmail: "o@t", hostId: "host" };
  const httpCmd = agentTurnFailureAppendCommand({ ...fBase, noticeId: "f-123", detail: "code=access_denied; httpStatusCode=403; requestId=req-safe" });
  assert.deepEqual(httpCmd.payload.residual.appMetadata.xmatrixFailureEvidence, { version: 1, category: "http", httpStatuses: [403], codes: ["access_denied"], requestIds: ["req-safe"], websocketCloseCodes: [], exitCodes: [] });
  assert.equal(httpCmd.payload.messageKind, "xmatrix.system.runtime-failure");
  const bgCmd = agentTurnFailureAppendCommand({ ...fBase, reason: "background_tasks_interrupted", noticeId: "gen-1", pendingTasks: 2 });
  assert.match(bgCmd.body, /lost background-task tracking.*with 2 tasks still pending/u);
  assert.equal(agentTurnFailureAppendCommand({ ...fBase, reason: "background_tasks_interrupted", noticeId: "bad key" }), null);
  const soMeta = agentTurnFailureAppendCommand({ ...fBase, reason: "harness_signed_out", signedOut: { harness: "claude", program: "Claude", machineId: "m", machineName: "mac" }, detail: "expired" }).payload.residual.appMetadata;
  assert.equal(soMeta.kind, "xmatrix.harness-signed-out.v1");

  // Problem notice deduplication, retryId locking, machine starts & sign-in separation.
  const mkProbFixture = (cmd) => {
    const src = { messageId: cmd.messageId, channelId: cmd.channelId };
    const anchor = { ...src, messageKind: cmd.messageKind, body: cmd.body, metadata: cmd.residual.appMetadata, from: { ...cmd.senderSnapshot, instanceId: cmd.agentRunProof?.instanceId, userId: "owner", agentId: cmd.principal.id, kind: cmd.principal.kind } };
    const messages = [anchor]; const pushes = []; let ann;
    const deps = {
      history: async () => ({ messages }),
      patch: async (_, i) => { const p = i.transform(ann?.payload); if (!p) return null; ann = { id: i.annotationId, namespace: i.namespace, authorUserId: SYSTEM_ANNOTATION_AUTHOR, payload: p }; anchor.commandResult = commandResultOf([ann]); return ann; },
      publish: async (_, i) => pushes.push(i.payload),
    };
    return { messages, pushes, anchor, deps, repeat: (n) => recordRepeatedAgentProblem({}, { ownerUserId: "owner", command: n }, deps), attach: (r) => updateAgentProblem({}, src, { retryId: r }, deps) };
  };
  const turnCmd = (noticeId, extra = {}) => agentTurnFailureAppendCommand({ ...fBase, detail: "Request timed out", noticeId, ...extra }).payload;
  const pf = mkProbFixture(turnCmd("one"));
  assert.deepEqual([await pf.repeat(turnCmd("one")), await pf.repeat(turnCmd("two")), await pf.repeat(turnCmd("three")), await pf.repeat(turnCmd("two"))], [false, true, true, true]);
  assert.deepEqual(pf.anchor.commandResult.problem, { count: 3, references: ["two", "three"] });
  assert.deepEqual([await pf.attach("a".repeat(64)), await pf.attach("b".repeat(64))], [true, false]);
  assert.deepEqual(mergeCommandResults(pf.pushes.at(-1), pf.pushes[0]), pf.anchor.commandResult);
  assert.equal(await pf.repeat(turnCmd("four", { detail: "Different" })), false);

  // Problem handoff transitions: handing_off -> idempotent -> handed_off, non-regressing, and manual instance lookup.
  const usageCmd = agentTurnFailureAppendCommand({
    ...fBase,
    detail: "Individual quota reached",
    reason: "usage_limited",
    resetsAt: "2026-12-27T00:00:00Z",
    noticeId: "quota-1",
  }).payload;
  const hf = mkProbFixture(usageCmd);
  const hSrc = { channelId: "channel", messageId: usageCmd.messageId };
  const handing = { status: "handing_off", mode: "auto", source: "@antigravity:1", at: "2026-12-24T16:00:00Z" };
  const handed = {
    status: "handed_off",
    mode: "auto",
    source: "@antigravity:1",
    successorName: "Codex",
    successorHarness: "codex",
    successorInstanceId: "channel:2",
    successorMachine: "Workstation",
    at: "2026-12-24T16:00:04Z",
  };
  assert.equal(await updateAgentProblem({}, hSrc, { handoff: handing }, hf.deps), true);
  assert.equal(await updateAgentProblem({}, hSrc, { handoff: handing }, hf.deps), true);
  assert.equal(hf.pushes.length, 1);
  assert.equal(await updateAgentProblem({}, hSrc, { handoff: handed }, hf.deps), true);
  assert.equal(hf.anchor.commandResult.problem.handoff.successorName, "Codex");
  // Stale handing_off or replay failed never downgrades handed_off.
  assert.equal(await updateAgentProblem({}, hSrc, { handoff: handing }, hf.deps), true);
  assert.equal(await updateAgentProblem({}, hSrc, { handoff: { status: "failed", mode: "auto", source: "@antigravity:1", reasonCode: "lifecycle_source_not_found", at: "2026-12-24T16:00:09Z" } }, hf.deps), true);
  assert.equal(hf.anchor.commandResult.problem.handoff.status, "handed_off");
  // Outcome classifier: 200 ok without handoff entry is noop; expected refusal codes warn instead of error.
  assert.equal(classifyUsageLimitHandoffOutcome({ status: 200, body: { ok: true, applied: [{ kind: "handoff", target: "antigravity:160", status: "queued", detail: "Codex" }] } }).kind, "handed_off");
  assert.equal(classifyUsageLimitHandoffOutcome({ status: 200, body: { ok: true, applied: [] } }).kind, "noop");
  assert.deepEqual(classifyUsageLimitHandoffOutcome({ status: 200, body: { ok: false, applied: [{ kind: "handoff", target: "antigravity:160", status: "error", code: "handoff_source_stop_unavailable" }] } }), { kind: "failed", code: "handoff_source_stop_unavailable", expectedRefusal: true });
  assert.deepEqual(classifyUsageLimitHandoffOutcome({ status: 200, body: { ok: false, applied: [{ kind: "handoff", target: "antigravity:160", status: "error", code: "lifecycle_source_not_found" }] } }), { kind: "failed", code: "lifecycle_source_not_found", expectedRefusal: true });
  assert.deepEqual(classifyUsageLimitHandoffOutcome({ status: 200, body: { ok: false, applied: [{ kind: "handoff", target: "antigravity:160", status: "error", code: "registration_machine_unavailable" }] } }), { kind: "failed", code: "registration_machine_unavailable", expectedRefusal: true });
  assert.deepEqual(classifyUsageLimitHandoffOutcome({ status: 403, body: { ok: false, applied: [], code: "channel_write_forbidden" } }), { kind: "failed", code: "channel_write_forbidden", expectedRefusal: false });
  // Manual handoff via recordProblemHandoffForInstance updates open usage_limited card in place.
  const hfManual = mkProbFixture(usageCmd);
  assert.equal(await recordProblemHandoffForInstance({}, {
    channelId: "channel",
    actorUserId: "owner",
    sourceInstanceId: "instance-1",
    handoff: { ...handed, mode: "manual" },
  }, hfManual.deps), true);
  assert.equal(hfManual.anchor.commandResult.problem.handoff.mode, "manual");
  assert.equal(hfManual.anchor.commandResult.problem.handoff.successorInstanceId, "channel:2");

  const startCmd = (runId) => machineRunFailureNoticeCommand({ ...fBase, runId, detail: "wrapper_startup_failed" });
  const mf = mkProbFixture(await startCmd("instance-1#1"));
  assert.deepEqual([await mf.repeat(await startCmd("instance-1#2")), await mf.repeat(await startCmd("other#2"))], [true, false]);
  const signInCmd = (runId, srcId) => signedOutStartNoticeCommand({ ...fBase, runId, sourceMessageId: srcId, sourceMention: "@test", signedOut: { machineId: "machine", harness: "codex", program: "Codex" } });
  const sf = mkProbFixture(await signInCmd("instance-1#1", "orig"));
  assert.deepEqual([await sf.repeat(await signInCmd("instance-1#2", "orig")), await sf.repeat(await signInCmd("instance-1#3", "new"))], [true, false]);

  // Signed-out turn: sign-in card, @auto fallback handoff, API key refusal recorded for routing vs Insufficient Balance.
  const signedOut = { harness: "claude", program: "Claude", machineId: "m", machineName: "mac" };
  const summon = { sourceMessageId: "m-1", sourceMention: "@claude fix" };
  const soPort = recordingAgentInstancePort({ signedOutTurn: async () => ({ signedOut, summon }) });
  const soSess = { principal: { ownerUserId: "owner", spaceId: "space", channelId: "channel", agentId: "a1", agentName: "claude", runId: "r1", executionKey: "e1" }, run: { instanceId: "i1", channelId: "channel", channelInstanceId: "1" }, presentation: {} };
  await soPort.port.execute(soSess, { type: "agent_lifecycle", channelId: "channel", layer: "application", status: "failed", reason: "harness_signed_out", detail: "OAuth expired" });
  assert.equal(soPort.commands[1].input.residual.appMetadata.kind, "xmatrix.harness-signed-out.v1");
  assert.deepEqual(await signedOutTurn({}, { runId: "r1", channelId: "c", ownerUserId: "o" }, { read: async () => ({ signedOut, unanswered: true, summon }), fallback: async () => ({ agentName: "grok" }), handedOn: async () => {} }), { signedOut });
  const apiKeyPort = recordingAgentInstancePort({ signedOutTurn: async () => ({ signedOut }), recordSignedOutTurn: async () => true });
  await apiKeyPort.port.execute(soSess, { type: "agent_lifecycle", channelId: "channel", layer: "application", status: "failed", reason: "turn_failed", detail: "Authentication Fails, Your api key: **** is invalid" });
  assert.equal(apiKeyPort.commands[0].family, "signed-out-turn-recorded");
  const balPort = recordingAgentInstancePort({ recordSignedOutTurn: async () => true });
  await balPort.port.execute(soSess, { type: "agent_lifecycle", channelId: "channel", layer: "application", status: "failed", reason: "turn_failed", detail: "Insufficient Balance" });
  assert.equal(balPort.commands.some((c) => c.family === "signed-out-turn-recorded"), false);

  // Stalled turn notice, HUB-D4 reply fallback, in-place consecutive stall updates, recovery, and idle/disconnect/rehydrated trace settlement.
  const sBase = { channelId: "ch-1", instanceId: "ch-1:3", address: "@deepseek:3", now: 1_000_000 + 6 * 60_000 };
  const running = (issue) => ({ status: "running", activeChannelId: "ch-1", activeMessageId: "m-1", ...(issue ? { issue } : {}) });
  const stalled = { kind: "stalled", sinceMillis: 1_000_000 };
  assert.match(stalledTurnNotice({ ...sBase, previous: running(), next: running(stalled) }).body, /^@deepseek:3 has shown no progress.*6 minutes/u);
  assert.equal(stalledTurnNotice({ ...sBase, previous: running(stalled), next: running(stalled) }), undefined);
  assert.equal(stalledTurnNotice({ ...sBase, next: { ...running(stalled), activeChannelId: "other" } }), undefined);

  const seenReplies = [];
  const fbLog = await capturingConsole(() => appendNoticeWithReplyFallback(
    (rid) => messageCall("append-message", async () => { seenReplies.push(rid); if (rid) throw new MessageAuthorityError("invalid_reply_target", 400, "gone"); return { sequence: 1 }; }),
    "m-1",
    (e) => e instanceof RuntimeAuthorityOperationError && e.status === 400 && e.authorityCode === "invalid_reply_target",
  ));
  assert.deepEqual([seenReplies, fbLog.error.length], [["m-1", undefined], 0]);

  const updatedNotices = []; const settledCalls = [];
  const stPort = recordingAgentInstancePort({
    respond: (fam) => (fam === "append-message" ? { sequence: 10 } : {}),
    updateSystemNotice: async (i) => { updatedNotices.push(i); return { sequence: 10, entityVersion: updatedNotices.length + 1 }; },
    upsertEvaluationTrace: async (i) => ({ evaluationId: i.evaluationId, status: i.turn.inProgress ? "running" : "settled" }),
    settleEvaluationTracesForInstance: async (i) => { settledCalls.push(i); return []; },
  });
  const stSess = channelInstanceSession();
  const baseMs = Date.now() - 18 * 60_000;
  await stPort.port.execute(stSess, { type: "channel_activity", requestId: "e1", channelId: "channel", messageId: "eval-1", activity: { kind: "work", startedAt: new Date(baseMs).toISOString(), endedAt: new Date(baseMs + 5_000).toISOString(), steps: [], inProgress: true } });
  const stallState = (mid, since) => ({ status: "running", activeChannelId: "channel", activeMessageId: mid, issue: { kind: "stalled", sinceMillis: since } });
  await stPort.port.execute(stSess, { type: "presence_update", status: "busy", runtimeState: stallState("m-1", baseMs) });
  stSess.presentation = { runtimeState: stallState("m-1", baseMs) };
  await stPort.port.execute(stSess, { type: "presence_update", status: "busy", runtimeState: stallState("m-2", baseMs + 6 * 60_000) });
  assert.deepEqual([stPort.commands.filter((c) => c.family === "append-message").length, updatedNotices.length, updatedNotices[0].appMetadata.stalledTurns], [1, 1, 2]);
  await stPort.port.execute(stSess, { type: "presence_update", status: "idle", runtimeState: { status: "idle", updatedAtMillis: Date.now() } });
  stSess.run.instanceStatus = "idle"; stSess.presentation = { runtimeState: { status: "idle" } };
  await stPort.port.execute(stSess, { type: "presence_update", status: "idle", runtimeState: { status: "idle", updatedAtMillis: Date.now() + 1000 } });
  assert.equal(settledCalls.length, 1);
  await stPort.port.execute(stSess, { type: "channel_message", requestId: "rm1", channelId: "channel", body: "Recovered!" });
  assert.equal(typeof updatedNotices[1].appMetadata.xmatrixStallRecoveredAt, "string");
  await stPort.port.disconnected(stSess);
  assert.equal(settledCalls.length, 2);
});

test("usage-limit handoff: pool hold ordering, Norn suppression, Cursor -32603, scoped retry, HUB-66/67/7B, and billing refusals", async () => {
  assert.deepEqual([usageLimitHandoffTarget(" claude ", "3"), usageLimitHandoffTarget("claude", undefined), usageLimitHandoffTarget(" ", "3")], [{ target: "claude:3", ordinal: 3 }, undefined, undefined]);

  const mkLim = (hold = async () => ({ quotaPoolId: "pool", limitedUntil: "2026-10-01T13:00:00.000Z", usedUp: "account" }), holdsNorn = async () => false, extra = {}) => {
    const { port, commands } = recordingAgentInstancePort({
      respond: (fam, i) => (fam === "registration-usage-limit-hold" ? hold(i) : { sequence: 7 }),
      offerUsageLimitRetry: async () => undefined,
      holdsNornRequest: holdsNorn,
      ...extra,
    });
    const session = {
      principal: { ownerUserId: "owner", spaceId: "space", channelId: "channel", agentId: "a1", agentName: "claude", runId: "r1", executionKey: "e1" },
      run: { instanceId: "i1", channelId: "channel", channelInstanceId: "3" },
      presentation: { model: "claude-opus-5-5", models: [{ id: "default", model: "claude-opus-5-5", displayName: "Opus", quotaScopes: ["Opus"] }] },
    };
    return { port, commands, session };
  };
  const limited = { type: "agent_lifecycle", channelId: "channel", layer: "application", status: "failed", reason: "usage_limited", detail: "You've hit your limit · resets 1pm", resetsAt: "2026-10-01T13:00:00Z" };

  // Account limit: hold -> notice -> declarative handoff (idempotent on replay); Norn request skips handoff; Cursor -32603 treated as usage_limited.
  const f1 = mkLim(); const f2 = mkLim();
  await f1.port.execute(f1.session, limited);
  await f2.port.execute(f2.session, limited);
  assert.deepEqual(f1.commands.map((c) => c.family), ["registration-usage-limit-hold", "append-message", "reconcile-usage-limit-handoff"]);
  assert.equal(f1.commands[2].input.requestId, f2.commands[2].input.requestId);

  const norn = mkLim(undefined, async () => true);
  await norn.port.execute(norn.session, limited);
  assert.deepEqual(norn.commands.map((c) => c.family), ["registration-usage-limit-hold", "append-message"]);

  const cursor = mkLim(undefined, async () => true);
  cursor.session.principal.agentName = "cursor";
  await cursor.port.execute(cursor.session, { ...limited, reason: "turn_failed", resetsAt: undefined, detail: "Cursor ACP turn failed: code=-32603 | [resource_exhausted]" });
  assert.deepEqual(cursor.commands.map((c) => c.family), ["registration-usage-limit-hold", "append-message"]);
  assert.deepEqual(cursor.commands[1].input.residual.appMetadata.xmatrixFailureEvidence.codes, ["-32603", "resource_exhausted"]);

  // Scoped & unresolved limits offer model-scoped retry rather than handoff; refused hold still hands off; ordinary failure does not.
  const scoped = mkLim(async () => ({ quotaPoolId: "pool", limitedUntil: "2026-11-19T18:00:00.000Z", usedUp: "scope", scope: "Fable" }));
  await scoped.port.execute(scoped.session, { ...limited, quotaScope: "Fable" });
  assert.deepEqual([scoped.commands.map((c) => c.family), scoped.commands[2].input.model], [["registration-usage-limit-hold", "append-message", "offer-usage-limit-retry"], { model: "claude-opus-5-5", quotaScopes: ["Fable"] }]);

  const unres = mkLim(async () => ({ quotaPoolId: "pool", limitedUntil: "2026-10-01T13:00:00.000Z", usedUp: "unresolved" }));
  await unres.port.execute(unres.session, { ...limited, quotaScope: "unresolved", quotaScopeReason: "usage_read_failed" });
  assert.deepEqual(unres.commands[2].input.model, { model: "claude-opus-5-5", quotaScopes: ["Opus"] });

  const refHold = mkLim(async () => { throw new RuntimeAuthorityOperationError("registration-usage-limit-hold", 409, { code: "forbidden" }); });
  await refHold.port.execute(refHold.session, limited);
  assert.equal(refHold.commands.at(-1).family, "reconcile-usage-limit-handoff");

  // HUB-66/67: idempotency_conflict / message_exists complete handoff with zero console.error; HUB-7B other error logs & skips handoff.
  for (const code of ["idempotency_conflict", "message_exists"]) {
    const rep = recordingAgentInstancePort({ respond: (fam) => (fam === "append-message" ? messageCall("append-message", async () => { throw new MessageAuthorityError(code, 409, "refused"); }) : { sequence: 7 }) });
    const log = await capturingConsole(() => rep.port.execute(f1.session, limited));
    assert.deepEqual([log.error.length, rep.commands.map((c) => c.family)], [0, ["registration-usage-limit-hold", "append-message", "reconcile-usage-limit-handoff"]]);
  }
  const errPort = recordingAgentInstancePort({ respond: (fam) => (fam === "append-message" ? messageCall("append-message", async () => { throw new MessageAuthorityError("message_sender_unavailable", 409, "refused"); }) : { sequence: 7 }) });
  const errLog = await capturingConsole(() => errPort.port.execute(f1.session, limited));
  assert.deepEqual([errLog.error[0][1].authorityCode, errPort.commands.map((c) => c.family)], ["message_sender_unavailable", ["registration-usage-limit-hold", "append-message"]]);

  // Billing refusals: account-wide vs Cursor scoped API hold; signed-out records turnSignedOutAt.
  const acctBill = mkLim();
  await acctBill.port.execute(acctBill.session, { ...limited, resetsAt: undefined, detail: "Your credit balance is too low to access the Anthropic API." });
  assert.deepEqual([acctBill.commands[0].input.billingRefusal, Object.hasOwn(acctBill.commands[0].input, "scopedBillingRefusal")], [true, false]);

  const scopedBill = mkLim(async () => ({ quotaPoolId: "pool", limitedUntil: "2027-11-20T00:00:00.000Z", usedUp: "scope", scope: "API" }));
  scopedBill.session.principal.agentName = "cursor";
  scopedBill.session.presentation = { model: "gemini-4-neon", models: [{ id: "gemini-4-neon", model: "gemini-4-neon", displayName: "N", quotaScopes: ["API"] }] };
  await scopedBill.port.execute(scopedBill.session, { ...limited, resetsAt: undefined, detail: "Add a payment method to continue" });
  assert.deepEqual([scopedBill.commands[0].input.billingRefusal, scopedBill.commands[0].input.scopedBillingRefusal, scopedBill.commands[0].input.quotaScope], [true, true, "API"]);

  let signedOutRecorded = 0;
  const soRec = mkLim(undefined, undefined, { recordSignedOutTurn: async () => { signedOutRecorded += 1; } });
  await soRec.port.execute(soRec.session, { ...limited, reason: "harness_signed_out", detail: "Antigravity is signed out" });
  assert.equal(signedOutRecorded, 1);
});

test("launch orders visible blocks by position while retaining replay coverage for removed triggers", () => {
  const messages = [
    msg("first", 1, "Ann", "Originally first", { position: "z" }),
    msg("b", 2, "Bob", "Second at same position", { position: "a" }),
    msg("a", 3, "Bob", "Moved up", { position: "a", entityVersion: 2 }),
    msg("removed", 4, "Ann", "Withdrawn", { deletedAt: READ_AT, entityVersion: 3 }),
  ];
  const ctx = renderLaunchContext({ channelId: "c1", messages, startedForId: "removed", complete: true });
  assert.deepEqual([...ctx.text.matchAll(/\[blockId=([^\]]+)\]/gu)].map(m => m[1]), ["a", "b", "first"]);
  assert.equal(ctx.startedFor, undefined);
  assert.equal(ctx.startedForPrompt, undefined);
  assert.deepEqual([ctx.throughSequence, ctx.snapshotFromSequence, ctx.editedVersions], [4, 1, { a: 2, removed: 3 }]);
  const cut = renderLaunchContext({ channelId: "c1", messages: messages.slice(0, 3), complete: true, maxChars: 1 });
  assert.match(cut.text, /channel doc read c1[\s\S]*Originally first/u);
  assert.doesNotMatch(cut.text, /Moved up|channel history/u);
});
