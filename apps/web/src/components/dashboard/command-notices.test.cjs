const assert = require("node:assert/strict");
const test = require("node:test");
require("./typescript-require.cjs").installTypeScriptRequire();
const { foldCommandNotices } = require("./command-notices.ts");
const { segmentMessageInteraction, controlView, controlNextStep, stopView, turnInterruptView } = require("./mention-invocation-state.ts");
const { parseAgentControlInvocations, parseAgentInterruptInvocation, mergeCommandResult } = require("@xmatrix/protocol");

const sentAt = "2026-10-21T21:08:00Z";
const human = (messageId, body, extra = {}) => ({ messageId, channelId: "c", body, sentAt,
  from: { kind: "user", label: "Daniel" }, ...extra });
const notice = (messageId, sourceMessageId, body, metadata = {}) => ({ messageId, channelId: "c", body, sentAt,
  from: { kind: "user", label: "xMatrix" }, metadata: { xmatrixSystemNotice: true, sourceMessageId, ...metadata } });

test("a switch's receipt and continuation fold into the statement that asked for them", () => {
  const outcomes = [{ kind: "effort", target: "claude:1", status: "switched", selected: "max" }];
  const { folded, noticesBySource } = foldCommandNotices([
    human("m1", "@claude:1 /effort max"),
    notice("r1", "m1", "Switched @claude:1 to `max`.", { controlOutcomes: outcomes }),
    notice("k1", "m1", "[xMatrix] xMatrix interrupted your previous turn", { xmatrixSwitchContinuation: { version: 1 } }),
  ]);
  assert.deepEqual([...folded].sort(), ["k1", "r1"]);
  assert.deepEqual(noticesBySource.get("m1").map(item => [item.messageId, item.controlOutcomes]), [["r1", outcomes]]);
});

test("a notice keeps its own row when its command is not on screen, edited, or not a command", () => {
  const { folded } = foldCommandNotices([
    notice("r1", "gone", "Switched @claude:1 to `max`."),
    human("m2", "@claude:1 /effort max", { editedAt: sentAt }),
    notice("r2", "m2", "Switched @claude:1 to `max`."),
    human("m3", "@claude please look"),
    notice("r3", "m3", "Retired syntax"),
  ]);
  assert.equal(folded.size, 0);
});

test("a refused reborn folds only the notice that names its address", () => {
  const { folded } = foldCommandNotices([
    human("m1", "@claude:1:reborn continue"),
    notice("r1", "m1", "xMatrix could not find @claude:1 to reborn."),
    notice("r2", "m1", "xMatrix could not find @claude:12 to reborn."),
  ]);
  assert.deepEqual([...folded], ["r1"]);
});

test("each statement claims its own span and outcome", () => {
  const body = "@claude:1 /model fable\n@claude:1 /effort";
  const controls = parseAgentControlInvocations(body);
  const outcomes = [{ kind: "model", target: "claude:1", status: "switched", selected: "fable" },
    { kind: "effort", target: "claude:1", status: "catalog", options: ["low", "max"], current: "max" }];
  const segments = segmentMessageInteraction(body, { controls,
    notices: [{ messageId: "r", body: "", sentAt, controlOutcomes: outcomes }] });
  const chips = segments.filter(segment => segment.presentationRef === "runtime-control.v1");
  assert.deepEqual(chips.map(chip => [chip.text, chip.outcome.status]),
    [["@claude:1 /model fable", "switched"], ["@claude:1 /effort", "catalog"]]);
  assert.equal(controlView(controls[0], outcomes[0], undefined, { fresh: false }).label, "Switched");
  assert.equal(controlView(controls[1], outcomes[1], undefined, { fresh: false }).label, "Options");
  assert.equal(controlView(controls[0], undefined, undefined, { fresh: true }).label, "Switching");
  assert.equal(controlView(controls[0], { kind: "model", target: "claude:9", status: "no_instance" }, undefined,
    { fresh: false }).label, "Not found");
  // A refusal reads as the Hub worded it, and a listed catalog counts its used-up models.
  const refused = controlView(controls[0], { kind: "model", target: "claude:1", status: "error",
    message: "the provider quota for fable on build-box is used up until 2026-11-19 18:00 UTC. @claude:1 stays on opus.",
    quotaExhausted: { model: "fable", resetsAt: "2026-11-19T18:00:00.000Z", machineName: "build-box" } }, undefined, { fresh: false });
  // The model was refused on the Hub's reading; its Instance was never asked.
  assert.deepEqual(refused.steps.map(step => [step.label, step.state]), [["Switch to fable requested", "done"],
    ["Refused by xMatrix on the provider's quota reading", "failed"]]);
  assert.deepEqual([refused.label, refused.detail], ["Failed",
    "Could not switch the model: the provider quota for fable on build-box is used up until 2026-11-19 18:00 UTC. @claude:1 stays on opus."]);
  assert.equal(controlView({ ...controls[0], value: undefined }, { kind: "model", target: "claude:1", status: "catalog",
    options: ["opus", "fable"], current: "opus", usedUp: [{ option: "fable", resetsAt: "2026-11-19T18:00:00.000Z" }] },
  undefined, { fresh: false }).detail, "2 models available; current: opus; 1 used up.");
});

test("a stop that fenced nothing reads the Hub's notice as its answer", () => {
  const missing = stopView([], { fresh: false, unavailable: false,
    notices: [{ messageId: "n", body: "xMatrix could not find a live instance for `@claude:3`.", sentAt, stopOutcome: "not_stopped" }] });
  assert.equal(missing.label, "Not stopped");
  assert.match(missing.detail, /could not find/u);
  const resting = stopView([], { fresh: false, unavailable: false,
    notices: [{ messageId: "n", body: "Stopped @claude:3. It was resting.", sentAt, stopOutcome: "stopped" }] });
  assert.equal(resting.label, "Stopped");
  assert.equal(resting.tone, "success");
});

test("a result the Hub recorded on the command is drawn there, and a live event applies to the held message", () => {
  const { commandResultHistoryMessage } = require("./channel-history.ts");
  const controls = [{ kind: "effort", target: "claude:1", status: "switched", selected: "max" }];
  const held = human("m1", "@claude:1 /effort max", { sequence: 1 });
  const answered = commandResultHistoryMessage([held], { messageId: "m1", annotationId: "a1", payload: { controls } });
  assert.deepEqual(answered.commandResult, { controls });
  const { noticesBySource, folded } = foldCommandNotices([answered]);
  assert.equal(folded.size, 0);
  assert.deepEqual(noticesBySource.get("m1").map(notice => notice.controlOutcomes), [controls]);
  assert.equal(commandResultHistoryMessage([held], { messageId: "other", annotationId: "a1", payload: {} }), undefined);
});

test("a note about a Run keeps the Run, so the summon that started it can show it", () => {
  const held = human("m1", "@auto fix it", { commandResult: { notes: [
    { id: "n1", text: "Couldn't start @codex on build-1.", at: sentAt, runId: "run:1" }] } });
  const { noticesBySource } = foldCommandNotices([held]);
  assert.deepEqual(noticesBySource.get("m1").map(notice => [notice.body, notice.runId]),
    [["Couldn't start @codex on build-1.", "run:1"]]);
});

test("legacy routine stop confirmations disappear without a loaded command, while causes and failures remain", () => {
  const stopped = { source: "machine_stop_result", stopOutcome: "completed", runId: "run:1" };
  const { folded } = foldCommandNotices([
    notice("routine", undefined, "Stopped @claude on build-1.", stopped),
    notice("source-unloaded", "gone", "Stopped @claude on build-1.", stopped),
    notice("withdrawn", undefined, "Daniel turned this Agent off.", { ...stopped, stopCause: "registration_disabled" }),
    notice("startup", undefined, "Startup failed. Cleanup confirmed.", { ...stopped, startupFailed: true }),
    notice("failed", undefined, "Couldn't stop @claude.", { ...stopped, stopOutcome: "failed" }),
    notice("unknown", undefined, "Stop result unavailable.", { source: stopped.source }),
    notice("other", undefined, "Another system fact.", { ...stopped, source: "other" }),
    human("human", "Stopped @claude on build-1.", { metadata: stopped }),
  ]);
  assert.deepEqual([...folded], ["routine", "source-unloaded"]);
});

test("settled Norn completion receipts, settings-ready wakes, switch continuations, retries, and real wire withdrawn/parameter-control rows fold out of the live document", () => {
  const controlSource = human("ctrl-1", "@codex:2 /fast on");
  const { folded, noticesBySource, questionnaireStatesByCard } = foldCommandNotices([
    { messageId: "norn-end:norn-ask:abc", channelId: "c", body: "@antigravity:1 The program finished: Answered(Yes)", sentAt, from: { kind: "user", label: "xMatrix" } },
    { messageId: "norn-end:norn-ask:failed", channelId: "c", body: "@antigravity:1 The program failed: timeout", sentAt, from: { kind: "user", label: "xMatrix" } },
    notice("settings-ready:card-1", undefined, "**codex**, the settings you asked for are in.", { xmatrixSettingsReady: { cardMessageId: "card-1", settings: ["secret:API_KEY"] } }),
    notice("switch-cont-1", "unloaded-source", "[xMatrix] resume on new model", { xmatrixSwitchContinuation: { version: 1 } }),
    notice("retry-1", undefined, "Retrying after transient capacity limit", { xmatrixTurnRetry: { state: "waiting", attempt: 1 } }),
    notice("stalled-recovered-1", undefined, "@codex:1 has shown no progress on this for 6 minutes.", { source: "turn_stalled", xmatrixStallRecoveredAt: sentAt }),
    // Real wire shape from historical Hub writes: `messageKind` is NOT projected to `metadata.kind`;
    // only `xmatrixQuestionnaireState` rides `metadata`.
    {
      messageId: "questionnaire-withdrawn:message:card-1",
      channelId: "c",
      body: "antigravity withdrew this question and is no longer waiting for an answer here.",
      sentAt,
      replyToMessageId: "message:card-1",
      from: { kind: "user", label: "xMatrix" },
      metadata: {
        xmatrixProvenance: "system_fact",
        xmatrixSystemNotice: true,
        xmatrixQuestionnaireState: { messageId: "message:card-1", state: "cancelled", reason: "interrupted" },
      },
    },
    controlSource,
    {
      messageId: "parameter-control:instance-1:ctrl-1",
      channelId: "c",
      body: "Set `fast` to `on` for codex:2.",
      sentAt,
      replyToMessageId: "ctrl-1",
      from: { kind: "user", label: "xMatrix" },
      metadata: { xmatrixProvenance: "system_fact", xmatrixSystemNotice: true },
    },
    human("prose-1", "Normal user prose stays visible."),
  ]);
  assert.deepEqual([...folded].sort(), [
    "norn-end:norn-ask:abc",
    "parameter-control:instance-1:ctrl-1",
    "questionnaire-withdrawn:message:card-1",
    "retry-1",
    "settings-ready:card-1",
    "stalled-recovered-1",
    "switch-cont-1",
  ]);
  assert.deepEqual(questionnaireStatesByCard.get("message:card-1"), {
    state: "cancelled",
    reason: "interrupted",
  });
  assert.deepEqual(noticesBySource.get("ctrl-1"), [{
    messageId: "parameter-control:instance-1:ctrl-1",
    body: "Set `fast` to `on` for codex:2.",
    sentAt,
    code: "parameter_control",
  }]);
});

test("all terminal norn-end notices fold into their loaded norn run source message regardless of return shape", () => {
  const source = human("prog-1", "```norn 1 run gsc\n{ total: 20 }\n```");
  const { folded } = foldCommandNotices([
    source,
    { messageId: "norn-end:prog-1", channelId: "c", body: "@antigravity:1 The program finished: {total: 20}", sentAt, from: { kind: "user", label: "xMatrix" } },
    { messageId: "norn-end:prog-1#norn:1", channelId: "c", body: "@antigravity:1 The program stopped: timeout", sentAt, from: { kind: "user", label: "xMatrix" } },
  ]);
  assert.deepEqual([...folded].sort(), ["norn-end:prog-1", "norn-end:prog-1#norn:1"]);
});

test("recalled-source norn orphans fold unless a comment is anchored on them, and edited norn_start_refused notes stay until cleared", () => {
  const recalledProg = human("recalled-1", "(recalled)", { recalledAt: sentAt });
  const recalledWithComment = human("recalled-2", "(recalled)", { recalledAt: sentAt });
  const editedProg = human("edited-1", "```norn 1 run demo\nbad\n```", {
    editedAt: sentAt,
    commandResult: {
      notes: [
        { id: "norn-start", text: "The program was not started:\n\n```text\n1:1 syntax\n```", at: sentAt, code: "norn_start_refused" },
      ],
    },
  });
  const fixedProg = human("fixed-1", "```norn 1 run demo\nAnswered(1)\n```", {
    editedAt: sentAt,
    commandResult: {
      notes: [
        { id: "norn-start", text: "", at: sentAt, code: "norn_start_refused", cleared: true },
      ],
    },
  });
  const { folded, noticesBySource } = foldCommandNotices([
    recalledProg,
    { messageId: "norn-end:recalled-1", channelId: "c", body: "@antigravity:1 The program stopped: boom", sentAt, from: { kind: "user", label: "xMatrix" } },
    { messageId: "system:recalled-1:abc", channelId: "c", replyToMessageId: "recalled-1", body: "The program was not started:\n\n```text\n1:1 err\n```", sentAt, from: { kind: "user", label: "xMatrix" } },
    recalledWithComment,
    { messageId: "norn-end:recalled-2", channelId: "c", body: "@antigravity:1 The program stopped: e26", sentAt, from: { kind: "user", label: "xMatrix" } },
    human("comment-on-orphan", "```comment\ntarget: norn-end:recalled-2\n```\nbug?", { parentMessageId: "norn-end:recalled-2" }),
    editedProg,
    fixedProg,
  ]);
  assert.deepEqual([...folded].sort(), ["norn-end:recalled-1", "system:recalled-1:abc"]);
  assert.equal(noticesBySource.get("edited-1")?.length, 1);
  assert.equal(noticesBySource.get("edited-1")?.[0]?.code, "norn_start_refused");
  assert.equal(noticesBySource.has("fixed-1"), false);
});

test("a switch written to a resting Instance waits for its wake", () => {
  const [switching] = parseAgentControlInvocations("@claude:3 /model fable");
  const view = controlView(switching, { kind: "model", target: "claude:3", status: "switched", selected: "claude-fable-5-2", onWake: true },
    undefined, { fresh: false });
  assert.deepEqual([view.label, view.detail, view.terminal], ["Queued",
    "@claude:3 is asleep. It starts on claude-fable-5-2 when it wakes.", true]);
  assert.deepEqual(view.steps.map(step => [step.label, step.state]),
    [["Switch to fable requested", "done"], ["Recorded for its next wake", "done"]]);
  const [effort] = parseAgentControlInvocations("@claude:3 /effort high");
  assert.equal(controlView(effort, { kind: "effort", target: "claude:3", status: "switched", selected: "high", onWake: true },
    undefined, { fresh: false }).detail, "@claude:3 is asleep. It starts at effort high when it wakes.");
});

test("a refused switch offers its author one step, said as what it does", () => {
  const [switching] = parseAgentControlInvocations("@claude:3 /model fable");
  const refused = (extra) => ({ kind: "model", target: "claude:3", status: "error", message: "refused", ...extra });
  assert.deepEqual(controlNextStep(switching, refused({ starting: true })), { label: "Send again", body: "@claude:3 /model fable" });
  assert.deepEqual(controlNextStep(switching, refused({ quotaExhausted: { model: "claude-fable-5-2", machineName: "build-box",
    elsewhere: [{ machineName: "spare box", harness: "claude" }, { machineName: "third", harness: "claude" }] } })),
  { label: "Continue on spare box with claude-fable-5-2",
    explanation: "Stops @claude:3 and starts a new @claude on spare box that continues its work on claude-fable-5-2. That machine's account still has quota for it.",
    body: '@claude:3:handoff:@claude machine:"spare box" model:claude-fable-5-2' });
  // Used up with nowhere else to run it, or refused for another reason: nothing to press.
  assert.equal(controlNextStep(switching, refused({ quotaExhausted: { model: "claude-fable-5-2" } })), undefined);
  assert.equal(controlNextStep(switching, refused({})), undefined);
  assert.equal(controlNextStep(switching, { kind: "model", target: "claude:3", status: "switched", selected: "fable" }), undefined);
});

test("queued busy-turn switches and structured settlements drive tone and copy without text-prefix guessing", () => {
  const [switching] = parseAgentControlInvocations("@claude:7 /model claude-opus-4-6");
  const queued = controlView(switching, {
    kind: "model", target: "claude:7", status: "switched", selected: "claude-opus-4-6",
    nextTurn: true, summary: "下一轮起用 claude-opus-4-6",
  }, undefined, { fresh: false });
  assert.deepEqual([queued.label, queued.tone, queued.terminal, queued.detail], [
    "Queued", "waiting", false, "下一轮起用 claude-opus-4-6",
  ]);

  const applied = controlView(switching, {
    kind: "model", target: "claude:7", status: "switched", selected: "claude-opus-4-6",
    settlement: "applied", summary: "已切到 claude-opus-4-6",
  }, undefined, { fresh: false });
  assert.deepEqual([applied.label, applied.tone, applied.terminal, applied.detail], [
    "Switched", "success", true, "已切到 claude-opus-4-6",
  ]);

  // Structured settlement="cancelled" / "superseded" stays neutral regardless of wording changes.
  const superseded = controlView(switching, {
    kind: "model", target: "claude:7", status: "error", settlement: "superseded",
    message: "replaced by newer switch", summary: "已被新命令取代，仍保持原模型",
  }, undefined, { fresh: false });
  assert.deepEqual([superseded.label, superseded.tone, superseded.terminal, superseded.detail], [
    "Cancelled", "neutral", true, "已被新命令取代，仍保持原模型",
  ]);

  const cancelled = controlView(switching, {
    kind: "model", target: "claude:7", status: "error", settlement: "cancelled",
    message: "cancelled", summary: "已取消，仍是 claude-sonnet-4-6",
  }, undefined, { fresh: false });
  assert.deepEqual([cancelled.label, cancelled.tone, cancelled.terminal], ["Cancelled", "neutral", true]);

  const refused = controlView(switching, {
    kind: "model", target: "claude:7", status: "error", settlement: "refused",
    message: "provider error", summary: "没切成，仍是 claude-sonnet-4-6（provider error）",
  }, undefined, { fresh: false });
  assert.deepEqual([refused.label, refused.tone, refused.detail], [
    "Failed", "error", "没切成，仍是 claude-sonnet-4-6（provider error）",
  ]);

  // Legacy Hub fallback: outcomes without `settlement` fall back to `status`.
  const legacySwitched = controlView(switching, {
    kind: "model", target: "claude:7", status: "switched", selected: "claude-opus-4-6",
  }, undefined, { fresh: false });
  assert.deepEqual([legacySwitched.label, legacySwitched.tone, legacySwitched.terminal], ["Switched", "success", true]);

  const legacyError = controlView(switching, {
    kind: "model", target: "claude:7", status: "error", message: "refused by older Hub",
  }, undefined, { fresh: false });
  assert.deepEqual([legacyError.label, legacyError.tone, legacyError.detail], [
    "Failed", "error", "Could not switch the model: refused by older Hub",
  ]);

  const [listing] = parseAgentControlInvocations("@claude:7 /model");
  const legacyCatalog = controlView(listing, {
    kind: "model", target: "claude:7", status: "catalog", current: "claude-sonnet-4-6", options: ["claude-sonnet-4-6"],
  }, undefined, { fresh: false });
  assert.deepEqual([legacyCatalog.label, legacyCatalog.tone, legacyCatalog.terminal], ["Options", "neutral", true]);
});

test("turn interrupt commands segment into turn-interrupt.v1 and render tone strictly from structured outcomes", () => {
  const body = "@claude:7:interrupt";
  const turnInterrupt = parseAgentInterruptInvocation(body);
  assert.ok(turnInterrupt);
  const segments = segmentMessageInteraction(body, { turnInterrupt });
  assert.equal(segments.length, 1);
  assert.equal(segments[0].presentationRef, "turn-interrupt.v1");

  // Protocol mergeCommandResult preserves structured outcomes on CommandResultNote.
  const merged = mergeCommandResult(undefined, "xmatrix.command-result:m1:turn-interrupt", {
    note: {
      text: "已中断 @claude:7 的当前轮，实例仍在运行（空闲待命）。",
      at: sentAt,
      outcomes: [{ status: "interrupted", instanceId: "inst-7", mentionTarget: "claude:7" }],
    },
  });
  const { noticesBySource } = foldCommandNotices([human("m1", body, { commandResult: merged })]);
  const notices = noticesBySource.get("m1");
  assert.equal(notices.length, 1);
  assert.deepEqual(notices[0].turnInterruptOutcomes, [
    { status: "interrupted", instanceId: "inst-7", mentionTarget: "claude:7" },
  ]);

  const ok = turnInterruptView(notices, { fresh: false });
  assert.deepEqual([ok.label, ok.tone, ok.detail], [
    "Interrupted", "success", "已中断 @claude:7 的当前轮，实例仍在运行（空闲待命）。",
  ]);

  const idle = turnInterruptView([{
    messageId: "n2", sentAt, body: "@claude:7 当前未在执行轮次，实例仍在运行（空闲待命）。",
    turnInterruptOutcomes: [{ status: "idle", mentionTarget: "claude:7" }],
  }], { fresh: false });
  assert.deepEqual([idle.label, idle.tone], ["Idle", "neutral"]);

  const unsupported = turnInterruptView([{
    messageId: "n3", sentAt, body: "@claude:7 当前不支持中断本轮（可升级 CLI 或使用 /stop）。",
    turnInterruptOutcomes: [{ status: "unsupported", mentionTarget: "claude:7" }],
  }], { fresh: false });
  assert.deepEqual([unsupported.label, unsupported.tone], ["Unsupported", "waiting"]);

  const missing = turnInterruptView([{
    messageId: "n4", sentAt, body: "未找到在线的 @claude:7，没有中断任何轮次。",
    turnInterruptOutcomes: [{ status: "no_instance", mentionTarget: "claude:7" }],
  }], { fresh: false });
  assert.deepEqual([missing.label, missing.tone], ["Failed", "error"]);

  const legacy = turnInterruptView([{ messageId: "n5", sentAt, body: "旧版纯文本回执" }], { fresh: false });
  assert.deepEqual([legacy.label, legacy.tone, legacy.detail], ["Interrupted", "neutral", "旧版纯文本回执"]);

  const pending = turnInterruptView(undefined, { fresh: true });
  assert.deepEqual([pending.label, pending.tone, pending.animate, pending.terminal], ["Interrupting", "active", true, false]);
});
