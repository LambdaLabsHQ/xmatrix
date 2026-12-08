const assert = require("node:assert/strict");
const test = require("node:test");
require("../dashboard/typescript-require.cjs").installTypeScriptRequire();

const {
  VoiceSessionChannelBridge,
  formatAgentReplyForSpeech,
  formatVoiceChannelTaskBody,
  formatVoiceTranscriptBlock,
  looksLikeInProgressAgentBlock,
  selectVoiceBackingAgentSummon,
} = require("./voice-session-channel.ts");

function makeRegistration(overrides = {}) {
  return {
    key: {
      spaceId: "sp-1",
      ownerUserId: "u-1",
      machineId: "machine:11111111-1111-1111-1111-111111111111",
      harness: "codex",
      ...overrides.key,
    },
    displayName: "codex",
    ownerName: "Daniel",
    machineName: "Mac Studio",
    version: 1,
    state: "enabled",
    models: [],
    routingReady: true,
    canManageOwnerGrant: true,
    canConfigureSpace: true,
    canRemoveFromSpace: true,
    live: { machine: { online: true }, running: [] },
    ...overrides,
  };
}

function createBridgeHarness(overrides = {}) {
  const createdCalls = [];
  const posted = [];
  const patched = [];
  const replies = [];
  const questions = [];
  const statuses = [];
  const readyChannels = [];
  let nextMsgSeq = 1;

  const bridge = new VoiceSessionChannelBridge({
    spaceId: "sp-1",
    spaceName: "Lambda Labs",
    memberName: "Daniel",
    userId: "u-1",
    getActiveSurface: () => ({ kind: "page", id: "p-1", title: "Voice Companion RFC" }),
    createChannel: async (input) => {
      createdCalls.push(input);
      return { id: "ch-voice-1", name: "voice-test" };
    },
    postMessage: async (input) => {
      const messageId = `msg-${nextMsgSeq++}`;
      posted.push({ ...input, messageId });
      return { messageId };
    },
    patchMessage: async (input) => {
      patched.push(input);
    },
    fetchHistory: async () => [],
    onChannelReady: (ch) => readyChannels.push(ch),
    onStatusLabel: (label) => statuses.push(label),
    onAgentReply: (payload) => replies.push(payload),
    onAgentQuestion: (payload) => questions.push(payload),
    idleFlushMs: 15,
    replySettleMs: 50,
    pollIntervalMs: 5_000,
    ...overrides,
  });

  return { bridge, createdCalls, posted, patched, replies, questions, statuses, readyChannels };
}

function channelMessageEvent(message, change = "created") {
  return {
    kind: "channel_message",
    change,
    spaceId: "sp-1",
    channelId: "ch-voice-1",
    channelName: "voice-test",
    isOwnMessage: false,
    at: Date.now(),
    message,
  };
}

function instanceStateEvent(status) {
  return {
    kind: "agent_instance_state",
    spaceId: "sp-1",
    channelId: "ch-voice-1",
    instanceId: "ch-voice-1:1",
    channelInstanceId: "codex:1",
    agentName: "codex",
    status,
    at: Date.now(),
  };
}

test("selectVoiceBackingAgentSummon prefers the user's online Codex on the voice machine and falls back cleanly to @auto", () => {
  const voiceMachineId = "machine:11111111-1111-1111-1111-111111111111";
  const otherMachineId = "machine:22222222-2222-2222-2222-222222222222";

  const preferred = selectVoiceBackingAgentSummon({
    userId: "u-1",
    voiceMachineId,
    voiceMachineName: "Mac Studio",
    registrations: [
      makeRegistration({ key: { ownerUserId: "u-2", machineId: otherMachineId, harness: "codex" }, machineName: "Peer Box" }),
      makeRegistration({ key: { ownerUserId: "u-1", machineId: voiceMachineId, harness: "claude" }, displayName: "claude", machineName: "Mac Studio" }),
      makeRegistration({ key: { ownerUserId: "u-1", machineId: voiceMachineId, harness: "codex" }, displayName: "codex", machineName: "Mac Studio" }),
    ],
  });
  assert.equal(preferred, '@codex machine:"Mac Studio"');

  const fallbackOwned = selectVoiceBackingAgentSummon({
    userId: "u-1",
    voiceMachineId,
    registrations: [
      makeRegistration({
        key: { ownerUserId: "u-1", machineId: voiceMachineId, harness: "codex" },
        live: { machine: { online: false }, running: [] },
      }),
      makeRegistration({
        key: { ownerUserId: "u-1", machineId: otherMachineId, harness: "claude" },
        displayName: "claude",
        machineName: "srv2006562",
      }),
    ],
  });
  assert.equal(fallbackOwned, "@claude machine:srv2006562");

  assert.equal(selectVoiceBackingAgentSummon({ userId: "u-1", registrations: [] }), "@auto");
});

test("formats transcript blocks, task prompts with restricted-surface redaction, and spoken replies cleanly", () => {
  const transcript = formatVoiceTranscriptBlock([
    { role: "user", text: "帮我新建一个测试频道" },
    { role: "assistant", text: "好的，我让后台马上创建" },
  ]);
  assert.match(transcript, /^\*\*Voice transcript\*\*/u);
  assert.match(transcript, /- \*\*You\*\*: 帮我新建一个测试频道/u);
  assert.match(transcript, /- \*\*Voice\*\*: 好的，我让后台马上创建/u);

  const openTaskBody = formatVoiceChannelTaskBody({
    summon: "@codex machine:srv2006562",
    spaceName: "Lambda Labs",
    activeSurface: { kind: "page", id: "p-1", title: "Voice Companion RFC" },
    task: "把这个文档补上写入能力说明",
  });
  assert.match(openTaskBody, /^@codex machine:srv2006562/u);
  assert.match(openTaskBody, /Page "Voice Companion RFC" \(page:p-1\)/u);

  const restrictedTaskBody = formatVoiceChannelTaskBody({
    summon: null,
    spaceName: "Lambda Labs",
    activeSurface: { kind: "page", id: "p-secret", title: "Executive Comp Plan", isRestricted: true },
    task: "新建一个公开讨论频道",
  });
  assert.doesNotMatch(restrictedTaskBody, /Executive Comp Plan/u);
  assert.doesNotMatch(restrictedTaskBody, /p-secret/u);
  assert.match(restrictedTaskBody, /Restricted Page/u);

  assert.equal(looksLikeInProgressAgentBlock("**进度：正在创建频道与文档**"), true);
  assert.equal(looksLikeInProgressAgentBlock("已创建频道 #语音测试 并更新文档。"), false);

  const spoken = formatAgentReplyForSpeech(
    "### 完成\n已新建 [Voice Spec](file:///tmp/x) 频道，详情：\n```bash\nxmatrix page create\n```\n**全部完成**。",
  );
  assert.equal(spoken, "完成 已新建 Voice Spec 频道，详情： [code omitted] 全部完成。");
});

test("never speaks progress while busy, honors authoritative execution.finalReply.messageId, and steers follow-ups without @instance interrupt", async () => {
  let finalReplyId = null;
  const { bridge, createdCalls, posted, patched, replies, questions } = createBridgeHarness({
    voiceMachineId: "machine:11111111-1111-1111-1111-111111111111",
    voiceMachineName: "srv2006562",
    getRegistrations: () => [
      makeRegistration({
        key: { ownerUserId: "u-1", machineId: "machine:11111111-1111-1111-1111-111111111111", harness: "codex" },
        machineName: "srv2006562",
      }),
    ],
    fetchFinalReplyMessageId: async (_channelId, sourceMessageId) =>
      sourceMessageId === "msg-2" ? finalReplyId : null,
  });

  try {
    await bridge.recordTranscript("user", "你好，听得到吗？");
    await bridge.recordTranscript("assistant", "听得到，请说。");
    assert.equal(createdCalls.length, 1);
    assert.equal(posted[0].launch, false);
    assert.equal(patched.length, 1);

    const res1 = await bridge.delegateTask("帮我新建一个叫语音测试的频道，再建一篇文档叫测试计划");
    assert.equal(res1.dispatched, true);
    assert.equal(posted[1].launch, true);
    assert.match(posted[1].body, /^@codex machine:srv2006562/u);

    // While Agent stays busy well past replySettleMs, progress blocks are NEVER spoken.
    bridge.handleLiveEvent(instanceStateEvent("busy"));
    bridge.handleLiveEvent(channelMessageEvent({
      id: "agent-progress-1",
      author: "codex",
      agentName: "codex",
      instanceId: "ch-voice-1:1",
      kind: "agent",
      body: "正在检查现有频道并准备创建文档。",
    }));
    await new Promise((r) => setTimeout(r, 120));
    assert.equal(replies.length, 0, "must never speak intermediate updates while Agent is busy");

    // Authoritative invocation receipt names the true final reply -> Voice speaks THAT block immediately.
    bridge.handleLiveEvent(channelMessageEvent({
      id: "agent-final-1",
      author: "codex",
      agentName: "codex",
      instanceId: "ch-voice-1:1",
      kind: "agent",
      body: "已完成：新建了 #语音测试 频道，并创建了《测试计划》文档。",
    }));
    finalReplyId = "agent-final-1";
    bridge.handleLiveEvent({
      kind: "channel_invocations_changed",
      spaceId: "sp-1",
      channelId: "ch-voice-1",
      at: Date.now(),
    });
    await new Promise((r) => setTimeout(r, 30));
    assert.equal(replies.length, 1);
    assert.equal(replies[0].messageId, "agent-final-1");
    assert.match(replies[0].spokenText, /新建了 #语音测试 频道/u);

    // Follow-up delegation sends plain steer message (NO @codex:1 prefix that would interrupt an active turn).
    const res2 = await bridge.delegateTask("再把测试计划里加一条验收标准");
    assert.equal(res2.dispatched, true);
    assert.equal(posted.length, 3);
    assert.doesNotMatch(posted[2].body, /^@codex:1/u);
    assert.match(posted[2].body, /^\[Voice task/u);

    // Norn question card still triggers immediate voice alert.
    bridge.handleLiveEvent(channelMessageEvent({
      id: "norn:abc123:0",
      author: "xMatrix",
      kind: "system",
      isNornCard: true,
      body: "@Daniel 确认删除旧文档吗？",
    }));
    assert.equal(questions.length, 1);
  } finally {
    bridge.dispose();
  }
});

test("blocks spoken transcript persistence into open Voice channel when restricted context is active (P0#2)", async () => {
  let publicAllowed = false;
  const { bridge, createdCalls, posted, patched } = createBridgeHarness({
    canRecordPublicTranscript: () => publicAllowed,
    getActiveSurface: () => ({ kind: "page", id: "p-secret", title: "Private Board Notes", isRestricted: true }),
  });

  try {
    await bridge.recordTranscript("user", "帮我总结一下 Private Board Notes 的数字");
    await bridge.recordTranscript("assistant", "这份受限文档里的 Q4 营收目标是 500 万。");

    assert.equal(createdCalls.length, 0, "must not create open channel or leak restricted transcripts");
    assert.equal(posted.length, 0);
    assert.equal(patched.length, 0);

    // Explicit task delegation still works, without writing restricted transcripts or restricted title.
    const res = await bridge.delegateTask("新建一个公开的每周同步频道");
    assert.equal(res.dispatched, true);
    assert.equal(createdCalls.length, 1);
    assert.equal(posted.length, 1, "must not post restricted transcript block");
    assert.equal(posted[0].launch, true);
    assert.doesNotMatch(posted[0].body, /Private Board Notes/u);
    assert.doesNotMatch(posted[0].body, /500 万/u);

    // Switching back to a previously allowed state still respects the gate dynamically.
    publicAllowed = false;
    await bridge.recordTranscript("assistant", "不应该写入公开频道");
    assert.equal(patched.length, 0);
  } finally {
    bridge.dispose();
  }
});
