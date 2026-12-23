import assert from "node:assert/strict";
import test from "node:test";
import * as P from "../dist/index.js";
import * as AIC from "../dist/agent-instance-catalogs.js";
import * as PD from "../dist/page-document.js";
import * as PJD from "../dist/page-json-diff.js";
import * as WC from "../dist/wire-contracts.js";
import { forAll, WEIRD_VALUES } from "./pbt.mjs";

const UUID = "11111111-2222-4333-8444-555555555555";

test("page-session-yjs, agent-instance-catalogs, and working-presence wire parsers", () => {
  for (const notice of [
    { type: "session", headRevision: 3, canEdit: true, docEpoch: "e1" },
    { type: "session", headRevision: null, canEdit: false },
    { type: "session-reset", reason: "rebuilt", docEpoch: "e2" },
    { type: "committed", revision: 4, headRevision: 4, author: "Ada" },
    { type: "suggestion", revision: 5, author: "Bob" },
    { type: "access", canEdit: true, canRead: true },
    { type: "error", code: "forbidden" },
  ]) {
    assert.equal(P.parsePageSessionNotice(JSON.stringify(notice))?.type, notice.type);
  }
  for (const bad of ["{", "null", "[]", JSON.stringify({ type: "session", headRevision: "x", canEdit: true }),
    JSON.stringify({ type: "committed", revision: "a", headRevision: 1 }), JSON.stringify({ type: "suggestion", revision: 1 }),
    JSON.stringify({ type: "error", code: "" }), JSON.stringify({ type: "block_updated", frame: null }),
    JSON.stringify({ type: "block_placement_changed", frame: null }), JSON.stringify({ type: "unknown" })]) {
    assert.equal(P.parsePageSessionNotice(bad), null);
  }

  const catalog = AIC.cleanAgentModelCatalog([
    null,
    { id: "opus", model: "claude-opus", displayName: "Opus", aliases: ["default"], isDefault: true, hidden: false,
      description: "Flagship", defaultReasoningEffort: "high", supportsPersonality: true, upgrade: "opus-5",
      inputModalities: ["text", "image"], quotaScopes: ["Fable"],
      supportedReasoningEfforts: [{ reasoningEffort: "high", description: "Deep" }, null] },
    { id: "opus-alias", model: "claude-opus", displayName: "Opus Alt", aliases: ["flagship"], isDefault: true },
  ]);
  assert.equal(catalog?.length, 1);
  assert.ok(catalog?.[0].aliases?.includes("flagship"));
  assert.equal(AIC.agentModelEntry(catalog, undefined)?.id, "opus");
  assert.equal(AIC.agentModelEntry(catalog, "flagship")?.id, "opus");
  assert.equal(AIC.agentModelEntry(catalog, "missing"), undefined);
  assert.equal(AIC.cleanAgentModelCatalog("bad"), undefined);
  const fastCatalog = AIC.cleanAgentModelCatalog([
    { id: "grok-4.7", model: "grok-4.7", displayName: "Grok 4.7", description: "SpaceXAI's latest frontier model" },
    { id: "grok-4.7-build-fast", model: "grok-4.7-build-fast", displayName: "Grok 4.7 Fast", description: "Fast variant. 2x the price." },
    { id: "grok-4.6", model: "grok-4.6", displayName: "Grok 4.6" },
    { id: "grok-4.5", model: "grok-4.5", displayName: "Grok 4.5" },
    { id: "grok-4.7-fast", model: "grok-4.7-fast", displayName: "Grok 4.7 Fast", description: "Fast variant. 2x the price." },
    { id: "same-a", model: "same-a", displayName: "Same", description: "one" },
    { id: "same-b", model: "same-b", displayName: "Same", description: "two" },
  ]);
  assert.equal(fastCatalog?.length, 6);
  assert.equal(fastCatalog?.[1].model, "grok-4.7-build-fast");
  assert.ok(fastCatalog?.[1].aliases?.includes("grok-4.7-fast"));
  assert.equal(AIC.agentModelEntry(fastCatalog, "grok-4.7-fast")?.model, "grok-4.7-build-fast");
  assert.equal(fastCatalog?.filter((entry) => entry.displayName === "Same").length, 2);
  assert.equal(AIC.cleanAgentPresentationText("  hi  ", 10), "hi");
  assert.deepEqual(AIC.cleanAgentPresentationTextList([" a ", "", "a", 1], 10), ["a"]);

  assert.equal(P.workingPresenceActorKey({ kind: "agent", id: "i1" }), "agent:i1");
  assert.equal(P.isActiveWorkingPresenceVerb("thinking"), true);
  assert.equal(P.isActiveWorkingPresenceVerb("idle"), false);
  const wp = P.parseWorkingPresenceInput({
    blockId: "m1", verb: "tool", object: "Edit src/a.ts", since: 1000,
    waitingOn: { kind: "ci", label: "GitHub", url: "https://github.com/a/b/pull/1" },
  });
  assert.equal(wp?.verb, "tool");
  assert.ok(P.parseWorkingPresenceRecord({
    actor: { kind: "agent", id: "i1", name: "codex" }, blockId: "m1", verb: "writing", since: 1000, updatedAt: 2000,
  }));
  assert.ok(P.workingPresenceFromRuntimeWaiting({ kind: "tool", detail: "cargo test", since: 1000 }, "m1"));
  assert.ok(P.workingPresenceFromRuntimeWaiting({ kind: "background", count: 2, since: 1000 }, "m1"));
  assert.ok(P.workingPresenceFromRuntimeWaiting({ kind: "user", label: "Daniel", since: 1000 }, "m1"));
  assert.ok(P.workingPresenceFromLiveFrame({ state: "thinking", anchorMessageId: "m1", phaseSince: 1000 }));
  assert.ok(P.workingPresenceFromLiveFrame({ state: "tool", toolName: "Read", toolDetail: "a.ts", anchorMessageId: "m1", phaseSince: 1000 }));
  assert.ok(P.workingPresenceFromLiveFrame({ state: "replying", replyMessageId: "m2", phaseSince: 1000 }));
  assert.deepEqual(P.commonAffixLengths("hello world", "hello there world"), { prefix: 6, suffix: 5 });
  assert.ok(P.computeEditCursorSpan("abc", "aXbc"));
  assert.deepEqual(P.computeEditCursorSpan("same", "same"), { charOffset: 4, charEnd: 4 });
});

test("low-coverage protocol primitives: failure, sender, trace, browser, keys, faces, avatar, stream-pipe, same-value", async () => {
  assert.ok(P.cleanRuntimeOperationFailure({
    code: "turn_failed", stage: "dispatch", retryable: true,
    diagnosticId: `diag_${UUID}`, originStage: "pg",
  }));
  assert.equal(P.cleanRuntimeOperationFailure({ code: "" }), undefined);
  assert.equal(P.erasedAccountMessageSender({ label: "Ada", email: "a@b.c", userId: "u1" }, "user", "u1", "u1").label, "Deleted account");

  const order = P.parseAgentTraceOrder({ streamId: UUID, sequence: 4 });
  assert.ok(order);
  assert.deepEqual(P.parseAgentTraceOrderCursor(P.agentTraceOrderCursor(order)), order);
  assert.equal(P.parseAgentTraceOrderCursor("bad"), undefined);

  assert.ok(P.parsePageAssistantOutput({
    stream: "s1", startedAt: 1000, seq: 1, type: "text", text: "hi",
    target: { page: UUID, session: "sess-1", turn: 1 },
  }));
  assert.ok(P.parsePageAssistantOutput({ stream: "s1", startedAt: 1000, seq: 2, type: "end" }));
  assert.equal(P.parsePageAssistantOutput({}), null);

  assert.ok(P.automationRunIdentity({ automationId: "a1", automationName: "Nightly", automationOccurrenceId: "o1" }));
  assert.equal(P.externalAppSource(null), undefined);

  assert.deepEqual(P.parseBlockRevisionCommand("/history blk-1 10"), { kind: "history", blockId: "blk-1", limit: 10 });
  assert.deepEqual(P.parseBlockRevisionCommand("/undo blk-1 v3"), { kind: "undo", blockId: "blk-1", expectedVersion: 3 });
  assert.equal(P.parseBlockRevisionCommand("plain text"), undefined);

  assert.equal(P.machineExecutionCompleted({ statusPhase: "turn_completed", completed: true, exitCode: 0 }), true);
  assert.equal(P.machineExecutionCompleted({ exitCode: 1 }), false);
  assert.equal(P.scheduledMachineExecutionCompleted({ statusPhase: "turn_completed", completed: true }), true);

  const bpMeta = P.browserPageMetadata({ href: "https://example.com/a", title: "Example" });
  assert.equal(P.browserPageOf(bpMeta)?.href, "https://example.com/a");
  assert.equal(P.browserPageOf({}), null);
  assert.equal(P.isChannelOrdinal("12"), true);
  assert.equal(P.isChannelOrdinal("abc"), false);
  const instId = P.naturalInstanceId({ channelId: "ch-1", channelInstanceId: "3" });
  assert.deepEqual(P.parseNaturalInstanceId(instId), { channelId: "ch-1", channelInstanceId: "3" });
  const runId = P.naturalRunId({ channelId: "ch-1", channelInstanceId: "3", runOrdinal: "2" });
  assert.deepEqual(P.parseNaturalRunId(runId), { channelId: "ch-1", channelInstanceId: "3", runOrdinal: "2" });
  assert.deepEqual(P.parseNaturalRunId(P.naturalRunId({ channelId: "ch-1", about: true, runOrdinal: "1" })), { channelId: "ch-1", about: true, runOrdinal: "1" });
  assert.equal(P.parseNaturalInstanceId("bad"), null);
  assert.equal(P.parseNaturalRunId("bad"), null);

  const snap = P.emptyChannelPresence("ch-1");
  const pid = P.presenceInstanceId("ch-1:1");
  const inst = { id: pid, agentId: "a1", agentName: "codex", status: "online", harness: "codex" };
  const s1 = P.reduceChannelPresence(snap, { type: "snapshot", snapshot: { channelId: "ch-1", instances: new Map([[pid, inst]]), humans: new Map(), humansCovered: true } });
  assert.equal(P.channelPresenceInstances(s1).length, 1);
  assert.ok(P.agentInstanceMemberPresence(inst));
  assert.ok(P.channelPresenceMember({ presence: s1 }, pid));
  assert.equal(P.isLiveChannel({ id: "ch-1", mode: "open", presence: s1 }), true);

  assert.equal(P.isDismissibleProblemMessageKind(P.RUNTIME_FAILURE_MESSAGE_KIND), true);
  assert.equal(P.isDismissibleProblemMessageKind(P.TURN_RETRY_MESSAGE_KIND), true);
  assert.equal(P.isDismissibleProblemNoticeMetadata({ xmatrixProvenance: "system_fact", xmatrixSystemNotice: true, xmatrixTurnFailure: true }), true);
  P.agentProblemOf({ body: "Agent failed", senderInstanceId: "ch-1:1", metadata: { xmatrixProvenance: "system_fact", xmatrixSystemNotice: true, xmatrixTurnFailure: true, reason: "timeout" } });
  P.agentProblemOf({
    body: "Sign in",
    senderInstanceId: "ch-1:1",
    metadata: { xmatrixProvenance: "system_fact", xmatrixSystemNotice: true, kind: P.HARNESS_SIGNED_OUT_NOTICE_KIND, signedOut: { machineId: "m1", harness: "codex", machineName: "mac" } },
  });

  const md = P.parseMarkdown("看https://example.com/path测试\n\n# 标题\n\n- item");
  assert.ok(md.children.length >= 2);
  assert.equal(P.parseLaunchParameterEvidence(null), undefined);

  assert.ok(P.agentFaceUrl("claude"));
  assert.ok(P.appFaceUrl("github"));
  assert.equal(P.faceInitials("Ada Lovelace"), "AL");
  assert.ok(P.staticFace({ kind: "app", name: "GitHub", appId: "github" }));
  assert.ok(P.faceKey({ kind: "human", name: "Ada", id: "u1" }));
  assert.ok(P.faceOfPageAuthor({ kind: "agent", id: "a1", label: "Codex", harness: "codex" }));
  assert.ok(P.faceOfPageAuthor({ kind: "user", id: "u1", label: "Ada" }));

  const evalTurn = {
    turnId: "t1", startedAt: "2026-01-01T00:00:00Z", endedAt: "2026-01-01T00:00:10Z", durationMs: 10_000,
    steps: [{ tool: "edit", detail: "a.ts", diff: "+line1\n-line2\n context", at: "2026-01-01T00:00:05Z" }],
  };
  assert.equal(P.evaluationTurnDurationMs(evalTurn.startedAt, evalTurn.endedAt), 10_000);
  assert.deepEqual(P.countUnifiedDiffLines("+a\n+b\n-c\n same"), { added: 2, removed: 1 });
  assert.ok(P.foldBlockEvaluationTraceTurns([evalTurn]));
  P.isValidBlockEvaluationTraceRecord({
    spaceId: "s1", channelId: "c1", evaluationId: "e1", subjectBlockId: "b1",
    actorInstanceId: "i1", actorName: "codex", status: "settled", turns: [evalTurn],
    totalDurationMs: 10_000, actionCount: 1, addedLines: 1, removedLines: 1,
    createdAt: "2026-01-01T00:00:00Z", updatedAt: "2026-01-01T00:00:10Z",
  });
  assert.equal(P.isValidBlockEvaluationTraceRecord(null), false);

  assert.ok(P.machineNotAnsweringDetail(3).includes("3"));
  assert.ok(P.repositoryAccessUnavailableDetail("a/b", "denied").includes("a/b"));
  assert.ok(P.publicMachineStartupFailure(P.repositoryAccessUnavailableDetail("a/b", "denied")));
  assert.equal(P.runPhaseBeforeReady(P.RUN_PHASES_BEFORE_READY[0]), true);

  assert.equal(P.pipeValue(2, (x) => x + 3, (x) => x * 4), 20);
  const doubled = P.pipeStream(
    async function* (src) { for await (const x of src) yield x * 2; },
    async function* (src) { for await (const x of src) yield x + 1; },
  );
  const out = [];
  for await (const v of doubled([1, 2, 3])) out.push(v);
  assert.equal(out.length, 3);

  for (const mime of P.HUMAN_AVATAR_MIME_TYPES) {
    assert.equal(P.humanAvatarMimeType(mime), mime);
    const ext = P.humanAvatarExtension(mime);
    const key = P.humanAvatarObjectKey("u1", "rev1", mime);
    assert.equal(P.humanAvatarMimeTypeForObjectKey(key), mime);
    assert.equal(typeof P.isHumanAvatarObjectPath(key), "boolean");
    assert.ok(ext.length >= 3);
  }
  assert.equal(P.humanAvatarBytesMatchMimeType(Uint8Array.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]), "image/png"), true);
  assert.equal(P.humanAvatarBytesMatchMimeType(Uint8Array.from([0xff, 0xd8, 0xff, 0xe0]), "image/jpeg"), true);
  assert.equal(P.humanAvatarBytesMatchMimeType(Uint8Array.from([0x52, 0x49, 0x46, 0x46, 0, 0, 0, 0, 0x57, 0x45, 0x42, 0x50]), "image/webp"), true);
  assert.equal(P.humanAvatarBytesMatchMimeType(Uint8Array.from([0, 1, 2, 3]), "image/png"), false);

  assert.ok(P.connectorReceiptMessageId("m1", "gmail").includes("gmail"));
  assert.equal(P.appResultRetentionDays("gmail"), 29);
  assert.ok(P.appResultRetentionNotice("gmail"));
  const receipt = P.connectorReceiptBody(["Gmail send: completed; sent"]);
  assert.ok(P.parseConnectorReceipt(receipt)?.length);
  assert.ok(P.connectorReceiptPreview(receipt));
  assert.equal(P.proposedValue("val"), "val");
  const fixes = P.connectorReceiptFixesOf({
    [P.CONNECTOR_RECEIPT_FIXES_KEY]: [{ providerId: "gmail", actionId: "send", executionId: "e1", remedy: { kind: "reconnect" } }],
  });
  assert.equal(fixes.length, 1);
  assert.ok(P.settingAddress(fixes[0]));

  assert.equal(P.sameValue({ a: [1, { b: 2 }] }, { a: [1, { b: 2 }] }), true);
  assert.equal(P.sameValue({ a: 1 }, { a: 2 }), false);
  assert.equal(P.sameValue(NaN, NaN), false);
  for (const w of WEIRD_VALUES) if (!Number.isNaN(w)) assert.equal(P.sameValue(w, w), true);
});

test("collaborator-declaration, harness-management, operational-mention-context, channel-history-fold, voice-handoff", () => {
  const decl = "```collaborators\n@claude:1 machine:mac model:opus effort:high goal:\"ship it\"\n@codex machine:linux\n```";
  const parsed = P.parseCollaboratorDeclaration(decl);
  assert.equal(parsed.facts.length, 2);
  assert.ok(P.formatCollaboratorDeclaration(parsed.facts).includes("@claude:1"));
  assert.equal(P.extractCollaboratorDeclarationBlocks(`Intro\n${decl}\nOutro`).length, 1);
  assert.equal(P.stripCollaboratorDeclarationBlocks(`Intro\n${decl}\nOutro`).includes("machine:mac"), false);
  assert.ok(P.parseCollaboratorReconcileDeclaration("@claude:1 model:opus effort:high"));
  assert.ok(P.diffCollaboratorDeclarations(parsed.facts, [parsed.facts[0]]));
  assert.ok(P.diffInlineCollaboratorBlocks(decl, "```collaborators\n@claude:1 model:sonnet\n```", parsed.facts));
  assert.equal(P.hasBirthplaceDeclarationCandidates("@claude model:opus fix it"), true);
  assert.equal(P.hasIncompleteAgentDeclaration("@claude model:"), true);
  assert.ok(P.parseBoundCollaboratorDeclarations("@claude:1 model:opus fix"));
  assert.ok(P.diffBirthplaceSummonDelta("@claude:1 model:opus fix", "@claude:1 model:sonnet fix", [
    { instanceId: "ch-1:1", channelInstanceId: 1, agentName: "claude", harness: "claude", status: "online" },
  ]));
  assert.ok(P.writtenBlockCommands("@claude:1 model:opus fix"));
  assert.ok(P.pendingBlockCommands("", "@claude:1 model:opus fix"));
  assert.ok(P.diffBlockCommands("@claude:1 fix a", "@claude:1 fix b"));
  assert.equal(P.resolveBlockFlushPlan("shortcut", "hello", "hello world").action, "commit");
  assert.equal(P.resolveBlockFlushPlan("pause", "hello", "hello @claude model:opus").holdsCommands, true);
  assert.equal(P.landedCommandProjection("a", "a\n\nb") !== undefined, true);
  assert.equal(typeof P.shouldBufferCollaborationDeclarationEdit("```collaborators\n@claude", "```collaborators\n@claude"), "boolean");

  const inv = P.parseHarnessInventory({
    schemaVersion: 1,
    capturedAt: "2026-01-01T00:00:00Z",
    items: [{
      id: "codex", installed: true, probeStatus: "ok", version: "1.2.0", observedAt: "2026-01-01T00:00:00Z",
      loginState: "signed_in", quotaAccessState: "granted",
      management: { canInstall: true, canUpdate: true, canUninstall: true, minimumVersion: "1.0.0", updateCommand: { argv: ["npm", "i", "-g", "@openai/codex"] } },
    }],
  });
  assert.equal(inv?.items.length, 1);
  assert.ok(P.harnessItemObservedAt(inv, inv.items[0]) > 0);
  assert.equal(P.validHarnessLoginCode("ABCD-1234"), true);
  const req = P.parseHarnessActionRequest({ presetId: "codex", action: "update", requestId: `harness:${UUID}` });
  assert.equal(req.action, "update");
  assert.equal(P.harnessOutputTail("a\nb\nc"), "a\nb\nc");
  assert.equal(P.parseHarnessActionResult({ presetId: "codex", action: "update", status: "succeeded", outputTail: "done" }, req).status, "succeeded");
  const mgmt = {
    install: { unix: { argv: ["npm", "i", "-g", "@openai/codex"] }, windows: null },
    update: { unix: { argv: ["npm", "i", "-g", "@openai/codex"] }, windows: null },
    uninstall: { unix: { argv: ["npm", "rm", "-g", "@openai/codex"] }, windows: null },
    login: { kind: "device", command: { argv: ["codex", "login"] } },
    accountLogin: { kind: "device", command: { argv: ["codex", "login", "--account"] } },
  };
  assert.equal(P.harnessActionAvailable(mgmt, "update"), true);
  assert.equal(P.harnessActionAvailable(mgmt, "install"), true);
  assert.equal(P.harnessActionAvailable(mgmt, "uninstall"), true);
  assert.equal(P.harnessActionAvailable(mgmt, "login_start_account"), true);
  assert.equal(P.harnessActionAvailable(mgmt, "refresh"), true);
  assert.equal(P.compareHarnessVersions("1.2.0", "1.10.0") < 0, true);
  assert.ok(P.harnessTooOld({ minimumVersion: { program: "Codex", version: "2.0.0" } }, "1.2.0"));
  assert.equal(P.harnessDisplayVersion("2025.09.12-4852336"), "2025.09.12");
  assert.ok(P.harnessTooOldSentence({ program: "Codex", version: "0.9.0", minimumVersion: "1.0.0", machineName: "mac" }).includes("Codex"));
  assert.ok(P.harnessCommandLabel({ command: "npm", args: ["i", "-g", "pkg"] }));
  assert.equal(P.harnessCommandLine({ command: "npm", args: ["i", "-g", "pkg"] }), "npm i -g pkg");

  const body = "Ping @codex:1 outside `@claude:1` and ```\n@grok\n``` and > @kimi";
  const ctx = P.operationalMentionContext(body);
  assert.ok(ctx.nonOperationalRanges.length >= 2);
  const ranges = P.nonOperationalMentionRanges(body);
  assert.equal(P.isOperationalMentionStart(5, ranges), true);
  assert.equal(P.isOperationalMentionSpan(body, 5, 13), true);
  assert.equal(P.filterOperationalMentions(body, [{ start: 5, end: 13 }, { start: 23, end: 32 }]).length, 1);
  assert.equal(P.hasOperationalAgentInvocation(body), true);
  assert.ok(P.literalMentionSourceOffsets("Hi @codex", "Hi @codex"));

  const rows = [
    { id: "m1", sequence: 1, body: "Hi", sender: { kind: "user", userId: "u1", label: "Ada" } },
    { id: "m2", sequence: 2, body: "▸ Worked for 3s", metadata: { xmatrixProvenance: "activity", xmatrixActivity: { kind: "work", startedAt: "2026-01-01T00:00:00Z", endedAt: "2026-01-01T00:00:03Z", steps: [] } } },
    { id: "m3", sequence: 3, body: P.PRIVATE_CONNECTOR_RESULT, metadata: { xmatrixProvenance: "connector_receipt", xmatrixConnectorOwnerUserId: "u1" } },
  ];
  assert.ok(P.classifyFoldableHistoryRow(rows[0]));
  assert.ok(P.classifyFoldableHistoryRow(rows[1]));
  assert.ok(P.visibleOwnedPrivateConnectorResultIds(rows, "u1"));
  assert.ok(P.selectFoldAwareHistoryWindow(rows, 2));

  assert.equal(P.isVoiceHandoffId(UUID), true);
  const vh = P.parseVoiceHandoff({ callId: "call-1", voiceBlockId: "blk-1", previousHandoffId: UUID, surface: { kind: "channel", id: "c1" } });
  assert.ok(vh);
  assert.ok(P.voiceHandoffOf({ [P.VOICE_HANDOFF_KEY]: vh }));
  assert.ok(P.parseVoiceAction({ kind: "end_call", callId: "call-1", handoffId: UUID }));
  assert.ok(P.projectStreamingVoiceFinalBody("Hello world").kind);

  forAll(901, 25, (r) => r.word(), (w) => {
    assert.equal(P.sameValue(w, w), true);
  });
});

test("channel-activity, agent-routing, github facts, public-share, codex-voice, norn-card, and math coverage", () => {
  // channel-activity
  const workMeta = {
    xmatrixProvenance: P.CHANNEL_ACTIVITY_PROVENANCE,
    xmatrixActivity: {
      kind: "work",
      startedAt: "2026-01-01T00:00:00Z",
      endedAt: "2026-01-01T00:00:05Z",
      steps: [{ kind: "tool", title: "Edit src/a.ts", diff: "+a\n-b\n c" }],
    },
  };
  assert.equal(P.isChannelActivity(workMeta), true);
  assert.equal(P.isRetiredPlanActivity({ xmatrixProvenance: "activity", xmatrixActivity: { kind: "plan" } }), true);
  const prAct = P.normalizeChannelActivity({ kind: "pull_request", repository: "a/b", number: 1, url: "https://github.com/a/b/pull/1" });
  assert.ok(P.channelActivityLine(prAct).length > 0);
  const workAct = P.normalizeChannelActivity({ kind: "work", startedAt: "2026-01-01T00:00:00Z", endedAt: "2026-01-01T00:00:05Z", steps: [] });
  assert.ok(P.channelActivityLine(workAct).length > 0);
  assert.equal(P.isWorkActivity({ xmatrixProvenance: "activity", xmatrixActivity: workAct }), true);
  assert.throws(() => P.normalizeChannelActivity({ kind: "plan" }));
  assert.equal(P.isBoundedMultiLineDiff("+a\n-b", 100), true);
  assert.equal(P.isBoundedMultiLineDiff("a".repeat(200), 50), false);
  assert.equal(P.isReservedMessageMetadataKey("xmatrixProvenance"), true);
  assert.deepEqual(P.callerMessageMetadata({ xmatrixProvenance: "activity", custom: 1 }), { custom: 1 });
  assert.ok(P.classifyChannelRecordSurface({ body: "hello", metadata: {} }));
  assert.ok(P.classifyChannelRecordSurface({ body: "hi", metadata: workMeta }));
  assert.equal(P.isDocumentBlockRecord({ body: "hello", metadata: {} }), true);
  assert.equal(typeof P.isNonDocumentRuntimeRecord({ body: "hi", metadata: { xmatrixProvenance: "activity", xmatrixActivity: workAct } }), "boolean");
  assert.equal(typeof P.isQuestionnaireAnswerMetadata({ kind: P.QUESTIONNAIRE_ANSWER_KIND }), "boolean");
  assert.ok(P.harnessProgramId("card-1").startsWith(P.NORN_HARNESS_PREFIX));
  assert.equal(typeof P.isAgentInstruction({ xmatrixProvenance: "agent_instruction" }), "boolean");
  assert.equal(typeof P.isSettledSystemTransitionRecord({ body: "Stopped", metadata: { xmatrixProvenance: "system_fact", xmatrixSystemNotice: true } }), "boolean");
  const merged = P.mergeCommandResult(undefined, "ann-1", { status: "running", summary: "Working" });
  assert.ok(P.mergeCommandResults(merged, { status: "completed", summary: "Done", steps: [] }));
  P.extractAgentInboxWakeSpec({
    body: "Please review",
    metadata: { xmatrixWake: { kind: "mention", sourceMessageId: "m1" } },
  });

  // agent-routing
  const now = Date.parse("2026-06-01T12:00:00Z");
  const modelOpts = P.routingModelOptions([
    { id: "opus", model: "claude-opus", displayName: "Opus", aliases: ["default"], isDefault: true, defaultReasoningEffort: "high", supportedReasoningEfforts: [{ reasoningEffort: "high", description: "Deep" }] },
    { id: "sonnet", model: "claude-sonnet", displayName: "Sonnet" },
  ]);
  assert.equal(modelOpts.length, 2);
  assert.equal(P.routingModelOptionNamed(modelOpts[0], "default"), true);
  assert.ok(P.routingModelEffortOptions(modelOpts, "opus").length >= 1);
  assert.ok(P.routingModelWrittenName(modelOpts[0], modelOpts));
  assert.ok(P.routingDefaultCatalogRow(modelOpts));
  assert.ok(P.routingModelCatalogObservation(modelOpts, new Date(now - 1000).toISOString(), now));
  assert.deepEqual(P.hostObservedRequirements(["github", "unknown"]), ["github"]);
  P.machineResourceObservation({ cpuIdlePct: 80, memAvailableMb: 8192, observedAt: new Date(now - 1000).toISOString() }, now);
  assert.ok(P.routingHarnessLabel("codex"));
  assert.ok(P.routingExclusionText(["offline", "quota_exhausted"]));
  const row = {
    harness: "codex", machineId: "m1", machineLabel: "mac", ownerLabel: "Ada",
    label: "codex@mac", remainingQuota: 0.75, quotaAssumed: false, excludedReasons: [],
  };
  assert.ok(P.routingChoiceIdentity(row));
  assert.ok(P.routingQuotaText(row));
  assert.equal(P.visibleRoutingChoiceRows([row]).length, 1);
  assert.ok(P.routingFailureText("no_eligible_host"));
  for (const source of P.ROUTING_DECISION_SOURCES) {
    assert.ok(P.routingDecisionCopy({ source, rows: [row], failureCode: "no_eligible_host" }).verdict);
  }
  assert.throws(() => P.parseAgentRoutingDeclaration({ harness: "codex", model: "gpt-5", effort: "high" }));
  assert.ok(P.parseAgentRoutingDeclaration({
    schemaVersion: 1, enabled: true, models: ["opus"], description: "Main host",
    availability: "unattended", modelAliases: { opus: "default" },
    capabilities: [{ key: "github", description: "GitHub access", expiresAt: new Date(now + 3600_000).toISOString() }],
  }));
  assert.ok(P.parseAgentRoutingRequirements({
    model: "opus", harness: "claude", effort: "high", unattended: true, requiredCapabilities: ["github"],
  }));
  assert.ok(P.clampRoutingQuotaObservedTime(now - 60_000, now));
  assert.ok(P.routingQuotaResetTime(new Date(now + 3600_000).toISOString()) > 0);
  const usage = {
    capturedAt: new Date(now - 10_000).toISOString(),
    windows: [{ label: "5h", remainingPercent: 60, resetsAt: new Date(now + 3600_000).toISOString() }],
  };
  P.routingQuotaObservation(usage, now);
  P.routingQuotaVerdict(usage, now);
  P.routingScopedQuotaExpiry(usage, now);
  assert.equal(typeof P.routingQuotaScopeConstrains("global", "claude", "opus"), "boolean");

  // github facts
  const prFact = {
    repository: "LambdaLabsHQ/xmatrix", number: 42, title: "Refactor",
    url: "https://github.com/LambdaLabsHQ/xmatrix/pull/42",
    state: "open", draft: false, merged: false, headSha: "abcdef1234567",
    ci: { state: "success", sha: "abcdef1234567", summary: "Passed" },
    reviewState: "approved",
  };
  assert.ok(P.githubPullRequestBlockMessageId("LambdaLabsHQ/xmatrix", 42, "ch-1").includes("42"));
  assert.ok(P.githubPullRequestStatusLabel(prFact));
  assert.ok(P.formatGitHubPullRequestStatusBody(prFact).includes("#42"));
  P.githubPullRequestFactOf({ [P.GITHUB_PULL_REQUEST_FACT_METADATA_KEY]: prFact });

  const wfFact = {
    kind: "group", repository: "LambdaLabsHQ/xmatrix", commitSha: "abcdef1234567",
    branch: "beta", state: "failed",
    runs: [{ runId: 99, name: "CI", status: "completed", conclusion: "failure", url: "https://github.com/LambdaLabsHQ/xmatrix/actions/runs/99" }],
  };
  assert.equal(P.normalizeGitHubWorkflowRunName("  CI / build  "), "CI / build");
  assert.ok(P.githubCommitRunBlockMessageId("LambdaLabsHQ/xmatrix", "abcdef1234567", "ch-1"));
  assert.ok(P.githubStandaloneRunBlockMessageId(99, "ch-1"));
  for (const st of ["running", "passed", "failed", "cancelled"]) assert.ok(P.githubWorkflowRunGroupStateLabel(st));
  P.githubWorkflowRunEntryStatusLabel(wfFact.runs[0]);
  const wfBody = P.formatGitHubWorkflowRunFact(wfFact);
  assert.ok(wfBody.length > 0);
  P.githubWorkflowRunFactOf({ [P.GITHUB_WORKFLOW_RUN_FACT_METADATA_KEY]: wfFact });
  P.parseLegacyGitHubWorkflowRunBody(wfBody);

  // public-share-url
  const pubId = "abcdefgh1234";
  assert.equal(P.isValidPublicShareId(pubId), true);
  assert.equal(P.isValidPublicShareId("SHORT"), false);
  assert.equal(P.normalizePublicSlug("  Hello World!  "), "hello-world");
  assert.equal(P.derivePublicSlugFromTitle("My Cool Page"), "my-cool-page");
  const seg = P.formatPublicShareSegment(pubId, "my-page");
  assert.deepEqual(P.parsePublicShareSegment(seg), { publicId: pubId, slug: "my-page" });
  assert.ok(P.canonicalPublicShareSegment({ publicId: pubId, title: "My Page" }).includes(pubId));
  assert.ok(P.publicSharePath("page", { publicId: pubId, publicSlug: "my-page" }).includes(pubId));
  assert.ok(P.unifiedSharePath("page", { publicId: pubId, publicSlug: "my-page", published: true }).includes(pubId));
  assert.ok(P.unifiedSharePath("channel", { publicId: pubId, published: false }).includes(pubId));
  const shortUrl = `https://xmatrix.sh/s/${seg}`;
  P.parseShareShortLink(shortUrl);
  P.extractShareShortLinkMatches(`See ${shortUrl} now`);
  P.extractShareShortIds(`See ${shortUrl} now`);

  // codex-voice, norn-request-card, blocks, markdown-math
  assert.equal(typeof P.isCodexVoiceName("alloy"), "boolean");
  P.parseCodexVoicePreference({ voice: "alloy" });
  assert.equal(typeof P.isCodexVoiceRequestId(`cv:${UUID}`), "boolean");
  assert.equal(typeof P.isCodexVoiceSessionId("sess-1"), "boolean");
  assert.equal(P.parseNornRequestOptionShorthand("Yes :: Ship it")?.label, "Yes");
  const pres = P.normalizeNornCardPresentation({ header: "Confirm", options: [{ label: "A", description: "Opt A" }], allowOther: true });
  if (pres) {
    const ser = P.serializeNornCardPresentation(pres);
    if (ser) P.parseNornCardPresentation(ser);
  }
  P.parseNornRequestResolution({ tag: "Answered", answer: "A" });
  P.parseNornRequestCardMetadata({
    xmatrixNornRequestCard: { requestRef: "req-1", verb: "choose", question: "Pick?", status: "pending", options: [{ label: "A" }] },
  });
  P.inferSelectedValuesFromAnswer("A", [{ label: "A", value: "A" }, { label: "B", value: "B" }]);
  P.parseNornFormAnswers(JSON.stringify({ q1: "A" }), [{ id: "q1", question: "Pick?", verb: "choose", options: [{ label: "A" }] }]);
  P.parseUnifiedBlockDiffFrame({
    type: "block_updated", containerKind: "channel", containerId: "ch-1", blockId: "b1", revision: 2, body: "hi",
  });
  const mathMd = P.parseMarkdown("Inline $x^2 + y^2$ and $\\alpha_1$ plus block:\n\n$$\n\\frac{a}{b} = c\n$$\n\n> quoted $z$\n");
  assert.ok(mathMd.children.length >= 2);
  P.promoteStandaloneDisplayMath(mathMd);
  P.parseMathMarkdownSource("$$a+b$$");
  forAll(902, 40, (r) => r.word(), (raw) => {
    const s1 = P.normalizePublicSlug(raw);
    assert.equal(P.normalizePublicSlug(s1), s1);
  });
});

test("page-document, page-markdown, page-json-diff, quota-probe, collaborator-declaration, and mention-context deep coverage", () => {
  const mdA = [
    "# Architecture Plan",
    "",
    "Intro with **bold**, *italic*, `code`, ~~strike~~, and [link](https://example.com) plus $x^2$.",
    "",
    "## Goals",
    "",
    "- [x] Cut bloat",
    "- [ ] Keep invariants",
    "",
    "| Pkg | Lines |",
    "| --- | ---: |",
    "| hub | 240k |",
    "",
    "```ts",
    "export const x = 1;",
    "```",
    "",
    "> Quote line with @codex",
    "",
    "---",
    "",
    "## Appendix",
    "",
    "See `packages/protocol/src/index.ts#L10-L20` and page:11111111-2222-4333-8444-555555555555.",
  ].join("\n");
  const mdB = mdA
    .replace("Cut bloat", "Cut 50% bloat")
    .replace("hub | 240k", "hub | 190k")
    .replace("## Appendix\n\nSee", "## Notes\n\nUpdated see");

  const docA = PD.markdownToPageDoc(mdA);
  const docB = PD.markdownToPageDoc(mdB);
  assert.ok(PD.markdownToPageDocSources(mdA));
  assert.ok(PD.pageDocToMarkdown(docA).includes("Architecture Plan"));
  assert.ok(PD.canonicalPageMarkdown(mdA).length > 0);
  const docWithEmpty = PD.markdownToPageDoc("# Title\n\n\u200B\n\nPara");
  assert.ok(PD.preserveLiveEmptyParagraphs(docWithEmpty, docA));
  const blocksA = PD.pageDocBlocks(docA);
  assert.ok(blocksA.length >= 3);
  assert.ok(PD.pageDocBlockAt(docA, 1));
  const changes = PD.pageDocChanges(docA, docB);
  assert.ok(changes.length >= 1);
  assert.ok(PD.carryPageDocKnown(docA, new Int32Array(docA.content?.length ?? 0), docB));
  assert.ok(PD.pageDocHunks(docA, docB).length >= 1);

  assert.equal(P.pageTitleLine(mdA)?.title, "Architecture Plan");
  assert.equal(P.sanitizePageTitle("  Hello / World  "), "Hello / World");
  assert.ok(P.resolvePageBlockIdForHash(mdA, "goals"));
  assert.ok(P.pageBlocks(mdA).length >= 3);
  assert.ok(P.pageRemovedSections(mdA, mdB).length >= 1);
  assert.ok(P.pageSection(mdA, "goals"));
  assert.ok(P.pageOutline(mdA).length >= 3);
  assert.ok(P.replacePageSection(mdA, "goals", "## Goals\n\n- Done")?.includes("Done"));
  assert.ok(P.pageBlockAt(mdA, 10));
  assert.ok(P.pageChangedBlocks(mdA, mdB).length >= 1);
  assert.equal(P.mergePageText(mdA, mdB, mdA).ok, true);
  assert.equal(P.mergePageWords("hello world today", "hello big world today", "hello world tomorrow", "ours").ok, true);
  assert.ok(P.mergePageConverging(mdA, mdB, mdA));
  assert.ok(P.pageLineDiff(mdA, mdB));
  assert.ok(P.pageChangeGist(mdA, mdB).gist);
  assert.ok(P.pageEditGlimpses(mdA, mdB).length >= 1);
  const ghRef = P.gitHubFileReferenceFrom("LambdaLabsHQ/xmatrix/blob/beta/packages/protocol/src/index.ts#L10-L20");
  if (ghRef) assert.ok(P.gitHubFileUrl(ghRef).includes("github.com"));
  P.gitHubFileReferences(mdA);
  P.pageMediaFile("diagram.png");
  P.pageFileEntry("spec.pdf");
  assert.equal(typeof P.isDuplicatedFullPageCorruption(mdA, `${mdA}\n\n${mdA}`), "boolean");
  assert.equal(P.isDuplicatedFullPageCorruption(mdA, mdB), false);

  const richDiff = PJD.pageRichDiffBlocks(mdA, mdB);
  assert.ok(richDiff.length >= 1);
  const jA = docA.toJSON();
  const jB = docB.toJSON();
  const jDiff = PJD.pageJsonDiff(jA, jB);
  assert.ok(jDiff);
  assert.ok(typeof PJD.pageDiffNodePlainText(jA, { includeDeleted: true }) === "string");

  // quota-probe
  const now = Date.parse("2026-06-01T12:00:00Z");
  const win1 = { label: "5h", remainingPercent: 40, resetsAt: new Date(now + 3600_000).toISOString(), windowMinutes: 300 };
  const win2 = { label: "7d", remainingPercent: 80, resetsAt: new Date(now + 86_400_000).toISOString(), windowMinutes: 10080 };
  const rec = P.routingQuotaRecord({ capturedAt: new Date(now - 5000).toISOString(), windows: [win1, win2] }, now, "claude");
  if (rec) {
    P.routingQuotaAccountPartExpiry(rec);
    P.routingQuotaRecordWithWindows(rec, [win1]);
  }
  P.fromPreScopeCursorWire({ capturedAt: new Date(now - 5000).toISOString(), windows: [win1] }, "cursor");
  const curWins = P.currentRoutingQuotaWindows([win1, win2], now);
  P.routingQuotaUsageWindows(curWins);
  P.mergeRoutingQuotaWindows([win1], [win2], now);
  P.routingQuotaPace(win1, now);
  P.attributeRoutingQuotaRefusal({ message: "rate limit exceeded", resetsAt: win1.resetsAt }, "claude", now);
  assert.throws(() => P.parseRoutingQuotaProbeRequest({ requestId: `qp:${UUID}`, harness: "codex", reason: "routing" }));

  // collaborator-declaration rich coverage
  const richDecl = [
    "```collaborators",
    "@claude:1 machine:studio model:opus effort:high repo:org/app branch:beta dir:apps/web goal:\"cut 50%\"",
    "@codex:2 machine:srv model:gpt-5 effort:medium",
    "- @gemini:3",
    "```",
  ].join("\n");
  const richParsed = P.parseCollaboratorDeclaration(richDecl);
  assert.ok(Array.isArray(richParsed.facts));
  P.formatCollaboratorDeclaration(richParsed.facts);
  P.collaboratorFactsFromPresence([
    { id: "ch-1:1", agentName: "claude", harness: "claude", status: "online", machineName: "studio", model: "opus", effort: "high" },
  ]);
  P.collaboratorFactsFromInstances([
    { instanceId: "ch-1:1", channelInstanceId: "1", agentName: "claude", harness: "claude", status: "online", machineId: "m1" },
  ]);
  P.parseCollaboratorReconcileDeclaration("@claude:1 model:sonnet effort:low\n- @codex:2");
  P.diffBirthplaceSummonDelta(
    "@claude machine:studio model:opus fix tests\n@codex review",
    "@claude machine:studio model:sonnet fix tests\n@codex review\n@gemini check",
    [{ instanceId: "ch-1:1", channelInstanceId: "1", agentName: "claude", harness: "claude", status: "online" }],
  );

  // operational-mention-context edge cases
  const tricky = [
    "Ping @codex:1 and [@claude](https://x.com/@grok) and https://example.com/@kimi",
    "Inline ``code @a`` and \\@escaped and \"quoted @b\"",
    "~~~js\nconst s = '@c';\n~~~",
    "> blockquote @d\n> second @e",
    "| col | @f |",
    "<a href=\"@g\">@h</a>",
    "Final @gemini:2!",
  ].join("\n\n");
  const tCtx = P.operationalMentionContext(tricky);
  assert.ok(tCtx.nonOperationalRanges.length >= 4);
  assert.equal(P.hasOperationalAgentInvocation(tricky), true);
  assert.equal(P.hasOperationalAgentInvocation("```txt\n@codex\n```"), false);
  P.literalMentionSourceOffsets(tricky, tricky);
});

test("auto-mention, plain-record, wire-contracts, status-tag, conversation-name, field-validation, instance-address", () => {
  assert.equal(typeof P.hasReuseSugarSuffix("@codex+"), "boolean");
  assert.equal(P.hasReuseSugarSuffix("@codex"), false);
  const tags = P.parseAutoLaunchTags({ harness: "codex", machine: "studio", model: "gpt-5", effort: "high", repo: "org/app", reuse: "idle" });
  P.launchReusePolicy(tags);
  assert.ok(P.machineLaunchTagValue("machine-1"));
  assert.ok(P.machineMentionValue("machine-1", "Studio"));
  assert.equal(typeof P.machineTagSelects("studio", "machine-1", "Studio"), "boolean");
  assert.equal(P.hasRetiredAgentLaunchMention("@auto"), false);
  assert.ok(P.formatAutoLaunchMention(tags).includes("model:gpt-5"));
  assert.ok(P.formatHandoffMention("@claude:1", tags).includes("@claude:1"));
  P.parseAutoLaunchMentions("Run @codex model:gpt-5 effort:high please");
  assert.equal(typeof P.isAutoLaunchSummonText("@codex model:gpt-5"), "boolean");
  assert.equal(typeof P.isConditionSummonText("machine:studio model:gpt-5"), "boolean");
  P.parseLaunchConditions("machine:studio model:gpt-5", 0);
  assert.ok(P.launchHarnessParameters(tags));

  assert.deepEqual(P.plainRecord({ a: 1 }), { a: 1 });
  assert.equal(P.plainRecord([1]), undefined);
  assert.equal(P.isPlainRecord({}), true);
  const shielded = P.shieldLoneSurrogatesInString("ok\uD800end");
  assert.equal(shielded.shielded, true);
  assert.equal(P.unshieldLoneSurrogatesInValue(shielded.text), "ok\uD800end");
  assert.ok(P.encodeMbtSentinelJson({ a: 1, b: "ok\uD800" }).length > 0);

  for (const v of ["1.0.0", "1.0.0-beta.1", "1.0.0-alpha.1", null]) assert.ok(WC.parseReleaseChannel(v));
  assert.equal(WC.extractProbeVersionToken("codex 1.2.3 (abc)"), "1.2.3");
  for (const tag of ["model", "effort", "machine", "repo", "unknown_tag"]) {
    P.parameterTagRule(tag);
    P.statusTagIcon(tag);
    assert.equal(typeof P.isUnlistedParameterTag(tag), "boolean");
  }

  assert.equal(P.stripSummonMentions("@codex:1 model:gpt-5 Fix login bug").includes("Fix login bug"), true);
  assert.equal(P.stripMarkdownImages("See ![alt](https://img/a.png) ok").includes("ok"), true);
  assert.equal(P.unwrapMarkdownLinks("Open [spec](https://example.com) now"), "Open spec now");
  assert.ok(P.automaticConversationName("@codex Fix the login bug in [auth](https://x.com)").length > 0);

  for (const p of ["allow", "confirm", "deny", "invalid"]) P.connectorActionPolicy(p);
  for (const p of ["read", "write", "admin", "invalid"]) P.connectorPermission(p);

  const fail = () => new Error("bad");
  assert.equal(P.requireSafeIntegerRange(5, 1, 10, fail), 5);
  assert.throws(() => P.requireSafeIntegerRange(99, 1, 10, fail));
  assert.equal(P.requireLowercaseSha256("a".repeat(64), fail), "a".repeat(64));
  assert.throws(() => P.requireLowercaseSha256("ZZZ", fail));
  assert.equal(P.hasControlCharacter("a\x00b"), true);
  assert.equal(P.replaceControlCharacters("a\x00b\nc", "", "\n"), "ab\nc");
  assert.equal(P.trimEnd("abc///", "/"), "abc");
  assert.equal(P.trimEdges("///abc///", "/"), "abc");
  assert.equal(P.postgresJsonText("hi\x00\uD800ok").includes("\x00"), false);
  assert.equal(P.sliceCodeUnitsSafe("hello 😀 world", 7).length <= 7, true);

  const inst = { channelInstanceId: "2", agentName: "codex", harness: "codex" };
  const addr = P.channelInstanceAddress(inst);
  assert.ok(addr);
  assert.ok(P.instanceAddressTokens(addr).length >= 1);
  assert.equal(P.addressesInstance("Please check @codex:2", addr), true);
  assert.equal(P.addressesInstance("Please check @claude:1", addr), false);
});
