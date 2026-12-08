const assert = require("node:assert/strict");
const test = require("node:test");
require("../dashboard/typescript-require.cjs").installTypeScriptRequire();

const {
  VoiceSessionChannelBridge,
  formatAgentReplyForSpeech,
  formatVoiceAgentInstanceMention,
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
    replySettleMs: 80,
    progressSettleMs: 300,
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

test("formats instance handles, transcript blocks, task prompts, and spoken replies cleanly", () => {
  assert.equal(formatVoiceAgentInstanceMention({ agentName: "codex", instanceId: "ch-99:2" }), "@codex:2");
  assert.equal(formatVoiceAgentInstanceMention({ channelInstanceId: "claude:3" }), "@claude:3");
  assert.equal(formatVoiceAgentInstanceMention({ agentName: "codex", instanceId: "invalid" }), null);

  const transcript = formatVoiceTranscriptBlock([
    { role: "user", text: "帮我新建一个测试频道" },
    { role: "assistant", text: "好的，我让后台马上创建" },
  ]);
  assert.match(transcript, /^\*\*Voice transcript\*\*/u);
  assert.match(transcript, /- \*\*You\*\*: 帮我新建一个测试频道/u);
  assert.match(transcript, /- \*\*Voice\*\*: 好的，我让后台马上创建/u);

  const taskBody = formatVoiceChannelTaskBody({
    summon: "@codex machine:srv2006562",
    spaceName: "Lambda Labs",
    activeSurface: { kind: "page", id: "p-1", title: "Voice Companion RFC" },
    task: "把这个文档补上写入能力说明",
  });
  assert.match(taskBody, /^@codex machine:srv2006562/u);
  assert.match(taskBody, /Page "Voice Companion RFC" \(page:p-1\)/u);
  assert.match(taskBody, /把这个文档补上写入能力说明/u);

  assert.equal(looksLikeInProgressAgentBlock("**进度：正在创建频道与文档**"), true);
  assert.equal(looksLikeInProgressAgentBlock("已创建频道 #语音测试 并更新文档。"), false);

  const spoken = formatAgentReplyForSpeech(
    "### 完成\n已新建 [Voice Spec](file:///tmp/x) 频道，详情：\n```bash\nxmatrix page create\n```\n**全部完成**。",
  );
  assert.equal(spoken, "完成 已新建 Voice Spec 频道，详情： [code omitted] 全部完成。");
});

test("lazily creates one open Voice channel, patches transcripts silently without waking Agent, and delegates tasks with live Agent reply speech", async () => {
  const { bridge, createdCalls, posted, patched, replies, questions, readyChannels } = createBridgeHarness({
    voiceMachineId: "machine:11111111-1111-1111-1111-111111111111",
    voiceMachineName: "srv2006562",
    getRegistrations: () => [
      makeRegistration({
        key: { ownerUserId: "u-1", machineId: "machine:11111111-1111-1111-1111-111111111111", harness: "codex" },
        machineName: "srv2006562",
      }),
    ],
  });

  try {
    assert.equal(bridge.getChannel(), null);
    assert.equal(createdCalls.length, 0);

    await bridge.recordTranscript("user", "你好，听得到吗？");
    await bridge.recordTranscript("assistant", "听得到，请说。");

    assert.equal(createdCalls.length, 1);
    assert.equal(readyChannels.length, 1);
    assert.equal(posted.length, 1);
    assert.equal(posted[0].launch, false);
    assert.equal(patched.length, 1);
    assert.equal(patched[0].messageId, "msg-1");
    assert.match(patched[0].body, /你好，听得到吗？/u);
    assert.match(patched[0].body, /听得到，请说。/u);

    const res1 = await bridge.delegateTask("帮我新建一个叫语音测试的频道，再建一篇文档叫测试计划");
    assert.equal(res1.dispatched, true);
    assert.equal(createdCalls.length, 1);
    assert.equal(posted.length, 2);
    assert.equal(posted[1].launch, true);
    assert.match(posted[1].body, /^@codex machine:srv2006562/u);
    assert.match(posted[1].body, /帮我新建一个叫语音测试的频道/u);

    const dup = await bridge.delegateTask("帮我新建一个叫语音测试的频道，再建一篇文档叫测试计划");
    assert.equal(dup.dispatched, false);
    assert.equal(posted.length, 2);

    await bridge.recordTranscript("assistant", "好的，已经交给后台助手处理。");
    assert.equal(posted.length, 2);
    assert.equal(patched.length, 2);
    assert.equal(patched[1].messageId, "msg-1");

    bridge.handleLiveEvent(instanceStateEvent("busy"));
    bridge.handleLiveEvent(channelMessageEvent({
      id: "agent-msg-1",
      author: "codex",
      agentName: "codex",
      instanceId: "ch-voice-1:1",
      kind: "agent",
      body: "**进度：正在创建频道与文档…**",
    }));
    bridge.handleLiveEvent(channelMessageEvent({
      id: "activity-1",
      author: "codex",
      kind: "agent",
      isActivity: true,
      body: "Ran 2 commands",
    }));
    await new Promise((r) => setTimeout(r, 40));
    assert.equal(replies.length, 0);

    bridge.handleLiveEvent(channelMessageEvent({
      id: "agent-msg-1",
      author: "codex",
      agentName: "codex",
      instanceId: "ch-voice-1:1",
      kind: "agent",
      body: "已完成：新建了 #语音测试 频道，并创建了《测试计划》文档。",
    }, "edited"));
    bridge.handleLiveEvent(instanceStateEvent("idle"));
    await new Promise((r) => setTimeout(r, 45));
    assert.equal(replies.length, 1);
    assert.match(replies[0].spokenText, /新建了 #语音测试 频道/u);

    const res2 = await bridge.delegateTask("再把测试计划里加一条验收标准");
    assert.equal(res2.dispatched, true);
    assert.equal(posted.length, 3);
    assert.match(posted[2].body, /^@codex:1\n/u);

    bridge.handleLiveEvent(channelMessageEvent({
      id: "norn:abc123:0",
      author: "xMatrix",
      kind: "system",
      isNornCard: true,
      body: "@Daniel 确认删除旧文档吗？",
    }));
    assert.equal(questions.length, 1);
    assert.match(questions[0].spokenText, /确认删除旧文档吗/u);
  } finally {
    bridge.dispose();
  }
});

test("first event being delegateTask still establishes transcript block with launch:false before waking Agent", async () => {
  const { bridge, posted, patched } = createBridgeHarness({
    getActiveSurface: () => ({ kind: "space", id: "sp-1", title: "Lambda Labs" }),
  });

  try {
    const res = await bridge.delegateTask("新建一个产品规划文档");
    assert.equal(res.dispatched, true);
    assert.equal(posted.length, 2);
    assert.equal(posted[0].launch, false);
    assert.equal(posted[1].launch, true);

    await bridge.recordTranscript("assistant", "好的，已经在处理了。");
    assert.equal(posted.length, 2);
    assert.equal(patched.length, 1);
    assert.equal(patched[0].messageId, "msg-1");
  } finally {
    bridge.dispose();
  }
});
