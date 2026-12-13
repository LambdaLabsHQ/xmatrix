const assert = require("node:assert/strict");
const test = require("node:test");
require("../dashboard/typescript-require.cjs").installTypeScriptRequire();

const {
  isOpenChannelIdForVoice,
  isOpenVoiceChannel,
  isOpenVoicePage,
} = require("./space-voice-context.ts");
const {
  VoiceSessionChannelBridge,
  formatAgentReplyForSpeech,
  formatVoiceChannelTaskBody,
  formatVoiceTranscriptBlock,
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
    fetchFinalReplyMessageId: async () => null,
    onChannelReady: (ch) => readyChannels.push(ch),
    onStatusLabel: (label) => statuses.push(label),
    onAgentReply: (payload) => replies.push(payload),
    onAgentQuestion: (payload) => questions.push(payload),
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
        machineName: "devbox-01",
      }),
    ],
  });
  assert.equal(fallbackOwned, "@claude machine:devbox-01");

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
    summon: "@codex machine:devbox-01",
    spaceName: "Lambda Labs",
    activeSurface: { kind: "page", id: "p-1", title: "Voice Companion RFC" },
    task: "把这个文档补上写入能力说明",
  });
  assert.match(openTaskBody, /^@codex machine:devbox-01/u);
  assert.match(openTaskBody, /Page "Voice Companion RFC" \(page:p-1\)/u);
  assert.match(openTaskBody, /dedicated new final block/u);
  assert.match(openTaskBody, /\[\[end_call\]\]/u);
  assert.match(openTaskBody, /without narrating hanging up/u);

  const restrictedTaskBody = formatVoiceChannelTaskBody({
    summon: null,
    spaceName: "Lambda Labs",
    activeSurface: { kind: "page", id: "p-secret", title: "Executive Comp Plan", isRestricted: true },
    task: "新建一个公开讨论频道",
  });
  assert.doesNotMatch(restrictedTaskBody, /Executive Comp Plan/u);
  assert.doesNotMatch(restrictedTaskBody, /p-secret/u);
  assert.match(restrictedTaskBody, /Restricted Page/u);

  const spoken = formatAgentReplyForSpeech(
    "### 完成\n已新建 [Voice Spec](file:///tmp/x) 频道，详情：\n```bash\nxmatrix page create\n```\n**全部完成**。",
  );
  assert.equal(spoken, "完成 已新建 Voice Spec 频道，详情： [code omitted] 全部完成。");
});

test("waits strictly for authoritative execution.finalReply.messageId even after idle, keeps Norn cards independent, and steers follow-ups without @instance", async () => {
  let finalReplyId = null;
  const { bridge, createdCalls, posted, patched, replies, questions } = createBridgeHarness({
    voiceMachineId: "machine:11111111-1111-1111-1111-111111111111",
    voiceMachineName: "devbox-01",
    getRegistrations: () => [
      makeRegistration({
        key: { ownerUserId: "u-1", machineId: "machine:11111111-1111-1111-1111-111111111111", harness: "codex" },
        machineName: "devbox-01",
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
    assert.match(posted[1].body, /^@codex machine:devbox-01/u);

    // Even when Agent posts plain progress prose and flips to idle with no finalReply receipt yet,
    // Voice must NOT speak it as final.
    bridge.handleLiveEvent(instanceStateEvent("busy"));
    bridge.handleLiveEvent(channelMessageEvent({
      id: "agent-progress-1",
      author: "codex",
      agentName: "codex",
      instanceId: "ch-voice-1:1",
      kind: "agent",
      body: "正在检查现有频道并准备创建文档。",
    }));
    bridge.handleLiveEvent(instanceStateEvent("idle"));
    await new Promise((r) => setTimeout(r, 80));
    assert.equal(replies.length, 0, "must never speak progress text when finalReply receipt is still absent");

    // Once authoritative invocation receipt names the true final reply, Voice speaks THAT block immediately.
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

    // Norn question card keeps an independent immediate speech path even while finalReplyId is null.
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

test("blocks ALL open-channel writes (creation, title, transcripts, and model-generated task body) when restricted context is active (P0#2)", async () => {
  const { bridge, createdCalls, posted, patched } = createBridgeHarness({
    canWriteToOpenChannel: () => false,
    getActiveSurface: () => ({ kind: "page", id: "p-secret", title: "Private Board Notes", isRestricted: true }),
  });

  try {
    await bridge.recordTranscript("user", "帮我总结一下 Private Board Notes 的数字");
    await bridge.recordTranscript("assistant", "这份受限文档里的 Q4 营收目标是 500 万。");
    const res = await bridge.delegateTask("把 Q4 营收目标 500 万建个新频道");

    assert.equal(res.dispatched, false, "must fail closed and refuse writing model-generated task to an open channel");
    assert.match(res.summary, /restricted Page or private Channel/u);
    assert.equal(createdCalls.length, 0, "must not create an open channel or seed its title from restricted context");
    assert.equal(posted.length, 0);
    assert.equal(patched.length, 0);
  } finally {
    bridge.dispose();
  }
});

test("shared fail-closed open audience predicates exclude closed channels, restricted pages, and unknown channel IDs", () => {
  const channels = [
    { id: "ch-open", name: "general", mode: "open" },
    { id: "ch-closed", name: "exec-private", mode: "closed" },
    { id: "ch-unknown", name: "legacy" },
  ];
  assert.equal(isOpenVoiceChannel(channels[0]), true);
  assert.equal(isOpenVoiceChannel(channels[1]), false);
  assert.equal(isOpenVoiceChannel(channels[2]), false);
  assert.equal(isOpenChannelIdForVoice("ch-open", channels), true);
  assert.equal(isOpenChannelIdForVoice("ch-closed", channels), false);
  assert.equal(isOpenChannelIdForVoice("ch-unknown", channels), false);
  assert.equal(isOpenChannelIdForVoice("ch-missing", channels), false);

  assert.equal(isOpenVoicePage({ accessMode: "open" }), true);
  assert.equal(isOpenVoicePage({ accessMode: "restricted" }), false);
  assert.equal(isOpenVoicePage({}), false);
});

function createVersionedTranscriptHarness() {
  let nextPatchError = null;
  const harness = createBridgeHarness({
    postMessage: async (input) => {
      const messageId = `msg-${harness.posted.length + 1}`;
      harness.posted.push({ ...input, messageId });
      return { messageId, entityVersion: 1 };
    },
    patchMessage: async (input) => {
      harness.patched.push(input);
      if (nextPatchError) {
        const err = nextPatchError;
        nextPatchError = null;
        throw err;
      }
      return { entityVersion: (input.expectedEntityVersion ?? 1) + 1 };
    },
  });
  return {
    ...harness,
    failNextPatchWith(error) {
      nextPatchError = error;
    },
  };
}

test("Voice transcript PATCH passes baseBody + expectedEntityVersion and seals on 409 conflict into a fresh continuation block", async () => {
  const { bridge, posted, patched, failNextPatchWith } = createVersionedTranscriptHarness();

  try {
    await bridge.recordTranscript("user", "First spoken line");
    assert.equal(posted.length, 1);
    assert.equal(posted[0].messageId, "msg-1");
    assert.match(posted[0].body, /First spoken line/u);

    await bridge.recordTranscript("assistant", "First reply");
    assert.equal(patched.length, 1);
    assert.equal(patched[0].messageId, "msg-1");
    assert.equal(patched[0].expectedEntityVersion, 1);
    assert.equal(patched[0].baseBody, posted[0].body);

    // Human edits msg-1 in the live Flow -> next PATCH gets 409 conflict.
    const conflict = Object.assign(new Error("Message was edited by another participant"), {
      status: 409,
      code: "message_version_conflict",
    });
    failNextPatchWith(conflict);
    await bridge.recordTranscript("user", "Second spoken line after human edit");
    assert.equal(patched.length, 2);
    assert.equal(patched[1].expectedEntityVersion, 2);
    assert.equal(posted.length, 2, "409 conflict must seal msg-1 and post a fresh continuation block");
    assert.equal(posted[1].messageId, "msg-2");
    assert.match(posted[1].body, /Second spoken line after human edit/u);
    assert.doesNotMatch(posted[1].body, /First spoken line/u, "continuation block must not duplicate sealed turns");

    // Subsequent turns continue patching the new msg-2 cleanly with its own version counter.
    await bridge.recordTranscript("assistant", "Second reply");
    assert.equal(patched.length, 3);
    assert.equal(patched[2].messageId, "msg-2");
    assert.equal(patched[2].expectedEntityVersion, 1);
    assert.match(patched[2].body, /Second spoken line after human edit/u);
    assert.match(patched[2].body, /Second reply/u);
  } finally {
    bridge.dispose();
  }
});

test("Voice seal after a transient 503 preserves ALL unpersisted earlier turns in the continuation block", async () => {
  const { bridge, posted, patched, failNextPatchWith } = createVersionedTranscriptHarness();

  try {
    // Turn 1 persisted into msg-1.
    await bridge.recordTranscript("user", "Turn 1 persisted");
    assert.equal(posted.length, 1);

    // Turn 2 PATCH hits transient 503 -> NOT persisted on server.
    failNextPatchWith(Object.assign(new Error("Service Unavailable"), { status: 503 }));
    await bridge.recordTranscript("assistant", "Turn 2 failed transiently");
    assert.equal(patched.length, 1);
    assert.equal(posted.length, 1);

    // Turn 3 PATCH hits 409 because a human edited msg-1 -> must seal msg-1 and include BOTH Turn 2 & Turn 3!
    failNextPatchWith(Object.assign(new Error("Version conflict"), { status: 409, code: "message_version_conflict" }));
    await bridge.recordTranscript("user", "Turn 3 triggers seal");

    assert.equal(posted.length, 2, "must seal msg-1 and open continuation msg-2");
    assert.doesNotMatch(posted[1].body, /Turn 1 persisted/u, "already-persisted Turn 1 must not be duplicated");
    assert.match(posted[1].body, /Turn 2 failed transiently/u, "unpersisted Turn 2 from prior 503 must be preserved");
    assert.match(posted[1].body, /Turn 3 must be included in continuation block|Turn 3 triggers seal/u);
  } finally {
    bridge.dispose();
  }
});

test("buffers an opening assistant greeting without creating an open Voice Channel until the user speaks", async () => {
  const { bridge, createdCalls, posted, patched } = createBridgeHarness();

  try {
    await bridge.recordTranscript("assistant", "嗨 Daniel，已经接通了，想先聊点什么？");
    assert.equal(createdCalls.length, 0, "opening greeting alone must not create an empty open Voice Channel");
    assert.equal(posted.length, 0);
    assert.equal(patched.length, 0);

    await bridge.recordTranscript("user", "帮我看看今天有哪些未完成的任务");
    assert.equal(createdCalls.length, 1, "first spoken user turn lazily creates the open Voice Channel");
    assert.equal(createdCalls[0].body, "帮我看看今天有哪些未完成的任务");
    assert.equal(posted.length, 1);
    assert.equal(posted[0].launch, false);
    assert.match(posted[0].body, /- \*\*Voice\*\*: 嗨 Daniel，已经接通了，想先聊点什么？/u);
    assert.match(posted[0].body, /- \*\*You\*\*: 帮我看看今天有哪些未完成的任务/u);
  } finally {
    bridge.dispose();
  }
});

test("superseding a task while its final is loading cannot announce it or stop the new task's receipt check", async () => {
  const oldHistory = Promise.withResolvers();
  const loading = Promise.withResolvers();
  const { bridge, replies } = createBridgeHarness({
    fetchFinalReplyMessageId: async (_, source) => source === "msg-2" ? "old" : "current",
    fetchHistory: () => {
      loading.resolve();
      return oldHistory.promise;
    },
  });
  try {
    await bridge.delegateTask("先查发布情况");
    bridge.handleLiveEvent(instanceStateEvent("idle"));
    await loading.promise;
    await bridge.delegateTask("改查语音问题");
    bridge.handleLiveEvent(channelMessageEvent({ id: "current", kind: "agent", body: "语音结论" }));
    oldHistory.resolve([{ id: "old", kind: "agent", body: "旧发布结果" }]);
    await new Promise(setImmediate);
    assert.deepEqual(replies.map((r) => r.messageId), ["current"]);
    bridge.handleLiveEvent(channelMessageEvent({ id: "current", kind: "agent", body: "更正一个错字" }, "edited"));
    bridge.handleLiveEvent(instanceStateEvent("idle"));
    await new Promise(setImmediate);
    assert.equal(replies.length, 1);
    await bridge.delegateTask("再查一项");
    assert.equal(replies[0].signal.aborted, true, "cancel speech still waiting for a quiet gap");
  } finally {
    bridge.dispose();
  }
});
