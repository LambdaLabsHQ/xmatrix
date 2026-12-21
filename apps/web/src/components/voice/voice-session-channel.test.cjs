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
  buildVoiceHandoffSurface,
  formatAgentReplyForSpeech,
  formatVoiceChannelTaskBody,
  formatVoiceTranscriptBlock,
  parseVoiceFinalReplyAction,
  selectChannelActiveAgentSummon,
  selectChannelVoiceAgentSummon,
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

function createBridgeHarness(overrides = {}, beforePost = () => {}) {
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
      beforePost(input);
      const messageId = input.clientMessageId || `msg-${nextMsgSeq++}`;
      posted.push({ ...input, messageId });
      return { messageId, sequence: 10 + posted.length };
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

function invocationsChanged() {
  return { kind: "channel_invocations_changed", spaceId: "sp-1", channelId: "ch-voice-1", at: Date.now() };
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

test("formats transcript blocks, clean handoff bodies, surface refs, and spoken replies without [[endcall]] residue", () => {
  const transcript = formatVoiceTranscriptBlock([
    { role: "user", text: "帮我新建一个测试频道" },
    { role: "assistant", text: "好的，我让后台马上创建" },
  ]);
  assert.match(transcript, /^\*\*Voice transcript\*\*/u);
  assert.match(transcript, /- \*\*You\*\*: 帮我新建一个测试频道/u);
  assert.match(transcript, /- \*\*Voice\*\*: 好的，我让后台马上创建/u);

  const firstHandoffBody = formatVoiceChannelTaskBody({
    summon: "@codex machine:devbox-01",
    task: "把这个文档补上写入能力说明",
  });
  assert.equal(firstHandoffBody, "@codex machine:devbox-01\n\n把这个文档补上写入能力说明");
  assert.doesNotMatch(firstHandoffBody, /\[Voice task/u);
  assert.doesNotMatch(firstHandoffBody, /\[\[end_call\]\]/u);
  assert.doesNotMatch(firstHandoffBody, /Voice companion will read/u);

  const followUpBody = formatVoiceChannelTaskBody({
    summon: null,
    task: "只看今天",
  });
  assert.equal(followUpBody, "只看今天");

  // Surface contract: omit global space, omit anchored channel itself, omit restricted, never pass title.
  assert.equal(
    buildVoiceHandoffSurface({
      mode: "global",
      activeSurface: { kind: "space", id: "sp-1", title: "Lambda Labs" },
    }),
    undefined,
  );
  assert.deepEqual(
    buildVoiceHandoffSurface({
      mode: "global",
      activeSurface: { kind: "page", id: "p-1", title: "Voice Companion RFC" },
    }),
    { kind: "page", id: "p-1" },
  );
  assert.equal(
    buildVoiceHandoffSurface({
      mode: "global",
      activeSurface: { kind: "page", id: "p-secret", title: "Executive Comp Plan", isRestricted: true },
    }),
    undefined,
  );
  assert.equal(
    buildVoiceHandoffSurface({
      mode: "channel",
      anchoredChannel: { id: "ch-priv-1", name: "login-refactor", isRestricted: true },
      activeSurface: { kind: "channel", id: "ch-priv-1", title: "login-refactor", isRestricted: true },
    }),
    undefined,
  );
  assert.deepEqual(
    buildVoiceHandoffSurface({
      mode: "channel",
      anchoredChannel: { id: "ch-priv-1", name: "login-refactor", isRestricted: true },
      activeSurface: { kind: "page", id: "p-open", title: "Design Spec", isRestricted: false },
    }),
    { kind: "page", id: "p-open" },
  );

  const spoken = formatAgentReplyForSpeech(
    "### 完成\n已新建 [Voice Spec](file:///tmp/x) 频道，详情：\n```bash\nxmatrix page create\n```\n**全部完成**。",
  );
  assert.equal(spoken, "完成 已新建 Voice Spec 频道，详情： [code omitted] 全部完成。");

  // Regression: stripping markdown underscores must never leave `[[endcall]]` behind.
  assert.equal(formatAgentReplyForSpeech("拜拜！[[end_call]]"), "拜拜！");
  assert.equal(formatAgentReplyForSpeech("关于 [[end_call]] 的说明已完成。"), "关于 的说明已完成。");

  assert.deepEqual(
    parseVoiceFinalReplyAction({ kind: "end_call", callId: "call-1", handoffId: "12345678-0000-4000-8000-000000000001" }),
    { kind: "end_call", callId: "call-1", handoffId: "12345678-0000-4000-8000-000000000001" },
  );
  assert.equal(parseVoiceFinalReplyAction({ kind: "end_call", callId: "", handoffId: "12345678-0000-4000-8000-000000000001" }), null);
  assert.equal(parseVoiceFinalReplyAction({ kind: "other", callId: "c", handoffId: "h" }), null);
});

test("waits strictly for authoritative execution.finalReply.messageId even after idle, keeps Norn cards independent, and steers follow-ups without @instance", async () => {
  let finalReplyId = null;
  let firstHandoffId = null;
  const { bridge, createdCalls, posted, patched, replies, questions } = createBridgeHarness({
    callId: "call-global-1",
    voiceMachineId: "machine:11111111-1111-1111-1111-111111111111",
    voiceMachineName: "devbox-01",
    getRegistrations: () => [
      makeRegistration({
        key: { ownerUserId: "u-1", machineId: "machine:11111111-1111-1111-1111-111111111111", harness: "codex" },
        machineName: "devbox-01",
      }),
    ],
    fetchFinalReplyMessageId: async (_channelId, sourceMessageId) =>
      sourceMessageId === firstHandoffId ? finalReplyId : null,
  });

  try {
    await bridge.recordTranscript("user", "你好，听得到吗？");
    await bridge.recordTranscript("assistant", "听得到，请说。");
    assert.equal(createdCalls.length, 1);
    assert.equal(posted[0].launch, false);
    assert.equal(patched.length, 1);

    const res1 = await bridge.delegateTask("帮我新建一个叫语音测试的频道，再建一篇文档叫测试计划", undefined, {
      itemId: "item-1",
    });
    assert.equal(res1.dispatched, true);
    firstHandoffId = res1.handoffId;
    assert.match(firstHandoffId, /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/u);
    assert.equal(posted[1].launch, true);
    assert.equal(posted[1].clientMessageId, firstHandoffId);
    assert.deepEqual(posted[1].voiceHandoff, {
      callId: "call-global-1",
      voiceBlockId: "msg-1",
      surface: { kind: "page", id: "p-1" },
    });
    assert.equal(posted[1].body, "@codex machine:devbox-01\n\n帮我新建一个叫语音测试的频道，再建一篇文档叫测试计划");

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
    bridge.handleLiveEvent(invocationsChanged());
    await new Promise((r) => setTimeout(r, 30));
    assert.equal(replies.length, 1);
    assert.equal(replies[0].messageId, "agent-final-1");
    assert.equal(replies[0].handoffId, firstHandoffId);
    assert.equal(replies[0].shouldEndCall, false);
    assert.match(replies[0].spokenText, /新建了 #语音测试 频道/u);

    // Follow-up delegation sends plain intent-only steer message with previousHandoffId.
    const res2 = await bridge.delegateTask("再把测试计划里加一条验收标准", undefined, { itemId: "item-2" });
    assert.equal(res2.dispatched, true);
    assert.equal(posted.length, 3);
    assert.equal(posted[2].body, "再把测试计划里加一条验收标准");
    assert.equal(posted[2].voiceHandoff.previousHandoffId, firstHandoffId);
    assert.doesNotMatch(posted[2].body, /^@codex/u);
    assert.doesNotMatch(posted[2].body, /^\[Voice task/u);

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
  let firstHandoffId = null;
  const { bridge, replies } = createBridgeHarness({
    fetchFinalReplyMessageId: async (_, source) => (source === firstHandoffId ? "old" : "current"),
    fetchHistory: () => {
      loading.resolve();
      return oldHistory.promise;
    },
  });
  try {
    const first = await bridge.delegateTask("先查发布情况");
    firstHandoffId = first.handoffId;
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

test("channel voice mode anchors strictly to the originating channel (including restricted), seals & folds on external AI writes, and syncs doc updates", async () => {
  let clock = 1_700_000_000_000;
  const activeBlocks = [];
  const docUpdates = [];
  const { bridge, createdCalls, posted, patched } = createBridgeHarness({
    mode: "channel",
    callId: "call-ch-1",
    anchoredChannel: { id: "ch-priv-1", name: "login-refactor", isRestricted: true },
    canWriteToOpenChannel: () => false,
    now: () => clock,
    getActiveSurface: () => ({ kind: "channel", id: "ch-priv-1", title: "login-refactor", isRestricted: true }),
    getChannelActiveAgentSummon: () => "@antigravity:1",
    onActiveVoiceBlockChange: (id) => activeBlocks.push(id),
    onChannelDocumentUpdate: (msg) => docUpdates.push(msg),
  });

  try {
    // Opening greeting buffers without persisting an empty block.
    await bridge.recordTranscript("assistant", "已接通，想先聊哪部分？");
    assert.equal(createdCalls.length, 0);
    assert.equal(posted.length, 0);

    // First user turn persists Voice Block #1 directly inside ch-priv-1 (never creates a new channel).
    await bridge.recordTranscript("user", "我们先看登录重构方案");
    assert.equal(createdCalls.length, 0, "channel mode must never create a standalone voice channel");
    assert.equal(posted.length, 1);
    assert.equal(posted[0].channelId, "ch-priv-1");
    assert.equal(posted[0].launch, false);
    assert.equal(posted[0].metadata.voiceBlock.callId, "call-ch-1");
    assert.equal(posted[0].metadata.voiceBlock.mode, "channel");
    assert.equal(posted[0].metadata.voiceBlock.segmentIndex, 1);
    assert.equal(activeBlocks.at(-1), "msg-1");

    // Another AI writes a document block into the anchored channel -> synced silently & triggers causal split.
    clock += 10_000;
    bridge.handleLiveEvent({
      kind: "channel_message",
      change: "created",
      spaceId: "sp-1",
      channelId: "ch-priv-1",
      channelName: "login-refactor",
      isOwnMessage: false,
      at: clock,
      message: {
        id: "ai-doc-1",
        author: "antigravity",
        agentName: "antigravity",
        instanceId: "ch-priv-1:1",
        kind: "agent",
        body: "这是初版登录重构方案，token 有效期 15 分钟。",
      },
    });
    assert.equal(docUpdates.length, 1);
    assert.equal(docUpdates[0].id, "ai-doc-1");

    // Next spoken turn seals & folds msg-1 at its causal position and creates continuation Voice Block #2 below ai-doc-1.
    clock += 5_000;
    await bridge.recordTranscript("user", "把 token 刷新逻辑改成静默续期");
    assert.equal(patched.length, 1);
    assert.equal(patched[0].messageId, "msg-1");
    assert.equal(patched[0].fold.defaultCollapsed, true);
    assert.equal(patched[0].fold.kind, "voice");
    assert.match(patched[0].fold.summary, /我们先看登录重构方案/u);

    assert.equal(posted.length, 2);
    assert.equal(posted[1].channelId, "ch-priv-1");
    assert.equal(posted[1].metadata.voiceBlock.callId, "call-ch-1");
    assert.equal(posted[1].metadata.voiceBlock.segmentIndex, 2);
    assert.match(posted[1].body, /把 token 刷新逻辑改成静默续期/u);
    assert.doesNotMatch(posted[1].body, /我们先看登录重构方案/u);
    assert.equal(activeBlocks.at(-1), "msg-2");

    // Delegating a task in channel mode routes to the channel's active Agent (@antigravity:1) inside ch-priv-1
    // and omits `surface` because the active surface is the anchored channel itself.
    const delegated = await bridge.delegateTask("把上面方案里的刷新逻辑改成静默续期");
    assert.equal(delegated.dispatched, true);
    assert.equal(posted.length, 3);
    assert.equal(posted[2].channelId, "ch-priv-1");
    assert.equal(posted[2].launch, true);
    assert.equal(posted[2].body, "@antigravity:1\n\n把上面方案里的刷新逻辑改成静默续期");
    assert.deepEqual(posted[2].voiceHandoff, {
      callId: "call-ch-1",
      voiceBlockId: "msg-2",
    });

    // Hangup seals & folds the active voice block cleanly.
    clock += 20_000;
    await bridge.sealActiveTranscriptBlock();
    assert.equal(patched.length, 2);
    assert.equal(patched[1].messageId, "msg-2");
    assert.equal(patched[1].fold.defaultCollapsed, true);
    assert.equal(patched[1].fold.kind, "voice");
    assert.match(patched[1].fold.summary, /^Part 2 · 把 token 刷新逻辑改成静默续期/u);
    assert.equal(activeBlocks.at(-1), null);
  } finally {
    bridge.dispose();
  }
});

test("channel voice explicit anchor places continuation under target block and routes explicit @mentions untouched", async () => {
  let clock = 1_700_000_100_000;
  const { bridge, posted, patched } = createBridgeHarness({
    mode: "channel",
    anchoredChannel: { id: "ch-open-1", name: "architecture", isRestricted: false },
    now: () => clock,
    getChannelActiveAgentSummon: () => "@antigravity:1",
  });

  try {
    await bridge.recordTranscript("user", "先过一遍整体结构");
    assert.equal(posted.length, 1);
    assert.equal(posted[0].underMessageId, undefined);

    // Explicit anchor under a specific historical block seals #1 and places #2 under that block.
    clock += 5_000;
    bridge.setAnchorMessageId("doc-block-7");
    await bridge.recordTranscript("user", "这段缓存失效策略有问题");
    assert.equal(patched.length, 1);
    assert.equal(patched[0].fold.kind, "voice");
    assert.equal(posted.length, 2);
    assert.equal(posted[1].underMessageId, "doc-block-7");
    assert.equal(posted[1].metadata.voiceBlock.anchorMessageId, "doc-block-7");

    // Explicit @mention in task is not overridden by channelActiveAgentSummon.
    assert.equal(
      selectChannelVoiceAgentSummon({
        task: "让 @codex 来写压测脚本",
        channelActiveAgentSummon: "@antigravity:1",
      }),
      null,
    );
    assert.equal(
      selectChannelActiveAgentSummon([
        { id: "m1", author: "Daniel", kind: "user", body: "hi" },
        { id: "m2", author: "codex", agentName: "codex", instanceId: "ch-open-1:2", kind: "agent", body: "done" },
      ]),
      "@codex:2",
    );
  } finally {
    bridge.dispose();
  }
});


test("greeting -> handoff -> user transcript -> assistant reply stays in one Voice Block with zero duplicate question or Part 2 split", async () => {
  let clock = 1_700_000_200_000;
  const handoffSnapshots = [];
  const { bridge, posted, patched } = createBridgeHarness({
    callId: "call-order-a",
    now: () => clock,
    getActiveSurface: () => ({ kind: "space", id: "sp-1", title: "Lambda Labs" }),
    onHandoffsChange: (list) => handoffSnapshots.push(list),
  });

  try {
    // 1. Opening greeting buffers in memory without creating a block yet.
    await bridge.recordTranscript("assistant", "Hi, Daniel!");
    assert.equal(posted.length, 0);

    // 2. Handoff arrives BEFORE user_done transcript.
    clock += 4_000;
    const handoff = await bridge.delegateTask("看一下我们现在这个空间最近有什么要注意的事情", undefined, {
      itemId: "item-greet-first",
    });
    assert.equal(handoff.dispatched, true);
    // posted[0] is the living transcript block (launch: false); posted[1] is the runtime voiceHandoff.
    assert.equal(posted.length, 2);
    assert.equal(posted[0].launch, false);
    assert.equal(posted[0].metadata.voiceBlock.segmentIndex, 1);
    assert.equal(posted[1].launch, true);
    assert.equal(posted[1].clientMessageId, handoff.handoffId);
    assert.deepEqual(posted[1].voiceHandoff, {
      callId: "call-order-a",
      voiceBlockId: posted[0].messageId,
    });
    assert.equal(posted[1].voiceHandoff.surface, undefined, "global space omits surface");

    // 3. User transcript arrives shortly after -> patches msg-1 IN PLACE (no Part 2!).
    clock += 1_000;
    await bridge.recordTranscript("user", "Hello, 你看一下我们现在这个空间最近有什么要注意的事情吗");
    assert.equal(posted.length, 2, "must NOT create Part 2 after handoff");
    assert.equal(patched.length, 1);
    assert.equal(patched[0].messageId, posted[0].messageId);
    const userMatches = patched[0].body.match(/\*\*You\*\*:/gu) ?? [];
    assert.equal(userMatches.length, 1, "user question must appear exactly once in transcript");

    // 4. Assistant acknowledgement arrives -> still patches msg-1 in place.
    clock += 2_000;
    await bridge.recordTranscript("assistant", "好，我来看看这个空间最近值得留意的情况。");
    assert.equal(posted.length, 2, "must stay in a single living block");
    assert.equal(patched.length, 2);

    // 5. Sealing folds with the user's question, NOT "Hi, Daniel!".
    clock += 10_000;
    await bridge.sealActiveTranscriptBlock();
    const sealPatch = patched[patched.length - 1];
    assert.equal(sealPatch.fold.kind, "voice");
    assert.match(sealPatch.fold.summary, /Hello, 你看一下我们现在这个空间最近有什么要注意的事情吗/u);
    assert.doesNotMatch(sealPatch.fold.summary, /Hi, Daniel!/u);
    assert.ok(handoffSnapshots.length >= 1);
  } finally {
    bridge.dispose();
  }
});

test("user transcript -> handoff -> mid-run steer -> repeat identical phrase as new request keeps idempotency and single block", async () => {
  const handoffReceipts = new Map();
  let failNextHandoffPost = false;
  const { bridge, posted, patched, replies } = createBridgeHarness({
    callId: "call-multi-1",
    getActiveSurface: () => ({ kind: "space", id: "sp-1", title: "Lambda Labs" }),
    fetchHandoffReceipt: async (_ch, sourceId) => handoffReceipts.get(sourceId) ?? null,
  }, input => {
    if (input.voiceHandoff && failNextHandoffPost) {
      failNextHandoffPost = false;
      throw new Error("temporary network error");
    }
  });

  try {
    // User speaks first, then handoff #1 dispatches.
    await bridge.recordTranscript("user", "查一下空间动态");
    assert.equal(posted.length, 1);
    const voiceBlockId = posted[0].messageId;

    const h1 = await bridge.delegateTask("查一下空间动态", undefined, { itemId: "item-a" });
    assert.equal(h1.dispatched, true);
    assert.equal(posted.length, 2);

    // Replaying the exact same itemId is an idempotent no-op.
    const h1Replay = await bridge.delegateTask("查一下空间动态", undefined, { itemId: "item-a" });
    assert.equal(h1Replay.dispatched, false);
    assert.equal(h1Replay.handoffId, h1.handoffId);
    assert.equal(posted.length, 2);

    // Mid-run steer ("只看今天"): does NOT split block, links previousHandoffId, supersedes h1.
    await bridge.recordTranscript("user", "只看今天");
    assert.equal(posted.length, 2, "must not open Part 2 on steer");
    assert.equal(patched.length, 1);

    const h2 = await bridge.delegateTask("只看今天", undefined, { itemId: "item-b" });
    assert.equal(h2.dispatched, true);
    assert.equal(posted.length, 3);
    assert.deepEqual(posted[2].voiceHandoff, {
      callId: "call-multi-1",
      voiceBlockId,
      previousHandoffId: h1.handoffId,
    });
    assert.equal(posted[2].body, "只看今天");
    assert.equal(bridge.getHandoffs().find((h) => h.handoffId === h1.handoffId)?.status, "superseded");

    // Only h2's final reply is spoken.
    bridge.handleLiveEvent(channelMessageEvent({
      id: "reply-h2",
      author: "codex",
      kind: "agent",
      body: "今天有 2 个新 PR。",
    }));
    handoffReceipts.set(h2.handoffId, {
      executionState: "completed",
      agentName: "codex",
      hostName: "test-voice-host",
      finalReplyMessageId: "reply-h2",
    });
    bridge.handleLiveEvent(invocationsChanged());
    await new Promise((r) => setTimeout(r, 20));
    assert.equal(replies.length, 1);
    assert.equal(replies[0].handoffId, h2.handoffId);
    assert.equal(bridge.getHandoffs().find((h) => h.handoffId === h2.handoffId)?.status, "completed");

    // Repeating the EXACT same phrase "只看今天" as a NEW request (new itemId) executes independently,
    // and if the first attempt fails, retryHandoff reuses the exact same canonical UUID clientMessageId.
    failNextHandoffPost = true;
    const h3Failed = await bridge.delegateTask("只看今天", undefined, { itemId: "item-c" });
    assert.equal(h3Failed.dispatched, false);
    assert.equal(bridge.getHandoffs().find((h) => h.handoffId === h3Failed.handoffId)?.status, "failed");

    const h3Retried = await bridge.retryHandoff(h3Failed.handoffId);
    assert.equal(h3Retried.dispatched, true);
    assert.equal(h3Retried.handoffId, h3Failed.handoffId, "retry must reuse stable handoffId");
    const retriedPost = posted[posted.length - 1];
    assert.equal(retriedPost.clientMessageId, h3Failed.handoffId);
    assert.equal(retriedPost.voiceHandoff.previousHandoffId, h2.handoffId);
  } finally {
    bridge.dispose();
  }
});

test("structured voiceAction hangs up ONLY when both callId and handoffId match, and prose [[end_call]] never triggers hangup", async () => {
  const receipts = new Map();
  const { bridge, replies } = createBridgeHarness({
    callId: "call-hangup-1",
    fetchHandoffReceipt: async (_ch, sourceId) => receipts.get(sourceId) ?? null,
  });

  async function deliver(intent, body, action) {
    const count = replies.length;
    const { handoffId } = await bridge.delegateTask(intent);
    const id = `reply-${count}`;
    bridge.handleLiveEvent(channelMessageEvent({ id, author: "codex", kind: "agent", body }));
    receipts.set(handoffId, {
      executionState: "completed",
      finalReplyMessageId: id,
      voiceAction: action?.(handoffId),
    });
    bridge.handleLiveEvent(invocationsChanged());
    await new Promise((resolve) => setTimeout(resolve, 20));
    assert.equal(replies.length, count + 1);
    return replies[count];
  }
  try {
    const prose = await deliver("解释一下 end_call 标记", "旧版使用 [[end_call]] 标记挂断，新版改为结构化动作。");
    assert.equal(prose.shouldEndCall, false);
    assert.doesNotMatch(prose.spokenText, /\[\[end/iu);
    const anotherCall = await deliver("继续看下一项", "这是第二项结论。",
      handoffId => ({ kind: "end_call", callId: "other-call", handoffId }));
    assert.equal(anotherCall.shouldEndCall, false);
    const stale = await deliver("接着说", "这是第三项结论。",
      () => ({ kind: "end_call", callId: "call-hangup-1", handoffId: prose.handoffId }));
    assert.equal(stale.shouldEndCall, false);
    const final = await deliver("好了，拜拜", "拜拜！",
      handoffId => ({ kind: "end_call", callId: "call-hangup-1", handoffId }));
    assert.equal(final.shouldEndCall, true);
    assert.equal(final.spokenText, "拜拜！");
  } finally {
    bridge.dispose();
  }
});

test("steered handoff does not settle on an earlier handoff's reply while running and hangs up on its own end_call", async () => {
  const receipts = new Map();
  const { bridge, replies } = createBridgeHarness({
    callId: "call-hangup-steered",
    fetchHandoffReceipt: async (_ch, sourceId) => receipts.get(sourceId) ?? null,
  });

  try {
    const h1 = await bridge.delegateTask("拜拜", undefined, { itemId: "item-1" });
    const h2 = await bridge.delegateTask("拜拜", undefined, { itemId: "item-2" });
    const h3 = await bridge.delegateTask("这就挂断了", undefined, { itemId: "item-3" });
    assert.equal(h1.dispatched && h2.dispatched && h3.dispatched, true);

    // Even if an older Hub or stale payload attaches h1's voiceAction while still running,
    // h3 must stay pending and NOT settle with shouldEndCall=false.
    bridge.handleLiveEvent(channelMessageEvent({ id: "reply-h1", author: "antigravity", kind: "agent", body: "好的，拜拜！有需要随时叫我。" }));
    receipts.set(h3.handoffId, {
      executionState: "running",
      finalReplyMessageId: "reply-h1",
      voiceAction: { kind: "end_call", callId: "call-hangup-steered", handoffId: h1.handoffId },
    });
    bridge.handleLiveEvent(invocationsChanged());
    await new Promise((resolve) => setTimeout(resolve, 20));
    assert.equal(replies.length, 0, "must not settle h3 on h1's voiceAction while running");
    assert.notEqual(bridge.getHandoffs().find((h) => h.handoffId === h3.handoffId)?.status, "completed");

    // Once h3's matching end_call lands, it settles and triggers auto-hangup.
    bridge.handleLiveEvent(channelMessageEvent({ id: "reply-h3", author: "antigravity", kind: "agent", body: "好的，拜拜！" }));
    receipts.set(h3.handoffId, {
      executionState: "running",
      finalReplyMessageId: "reply-h3",
      voiceAction: { kind: "end_call", callId: "call-hangup-steered", handoffId: h3.handoffId },
    });
    bridge.handleLiveEvent(invocationsChanged());
    await new Promise((resolve) => setTimeout(resolve, 20));
    assert.equal(replies.length, 1);
    assert.equal(replies[0].handoffId, h3.handoffId);
    assert.equal(replies[0].messageId, "reply-h3");
    assert.equal(replies[0].shouldEndCall, true);
    assert.equal(replies[0].spokenText, "好的，拜拜！");
  } finally {
    bridge.dispose();
  }
});

test("handoff-only Voice Block seals using the handoff intent as its summary when no user transcript arrived", async () => {
  const { bridge, patched } = createBridgeHarness({
    callId: "call-intent-fallback",
  });

  try {
    await bridge.recordTranscript("assistant", "Hi, Daniel!");
    await bridge.delegateTask("检查发版流水线状态");
    await bridge.sealActiveTranscriptBlock();
    const sealPatch = patched[patched.length - 1];
    assert.equal(sealPatch.fold.kind, "voice");
    assert.match(sealPatch.fold.summary, /检查发版流水线状态/u);
    assert.doesNotMatch(sealPatch.fold.summary, /Hi, Daniel!/u);
  } finally {
    bridge.dispose();
  }
});

test("history replay cannot move the call below older prose, but new replies do start a segment", async () => {
  const history = [{ id: "earlier", sequence: 8, kind: "agent", body: "Earlier message" }];
  const { bridge, patched, posted } = createBridgeHarness({ fetchHistory: async () => history });
  try {
    await bridge.delegateTask("看一下发布记录");
    assert.equal(posted[0].body, "**Voice transcript**");
    await bridge.runSafetyPollTick();
    await bridge.recordTranscript("user", "看一下发布记录");
    assert.equal(posted.length, 2);
    assert.equal(patched[0].messageId, posted[0].messageId);
    history.push({ id: "later", sequence: 15, kind: "agent", body: "Later message" });
    await bridge.runSafetyPollTick();
    await bridge.recordTranscript("user", "再看一项");
    assert.equal(posted.length, 3);
    assert.equal(posted[2].metadata.voiceBlock.segmentIndex, 2);
  } finally { bridge.dispose(); }
});

test("a lost acknowledgement retries the same body, view and source after navigation", async () => {
  const attempts = [];
  let surface = { kind: "space", id: "sp-1" };
  const { bridge, posted } = createBridgeHarness({ getActiveSurface: () => surface }, input => {
    if (!input.voiceHandoff) return;
    attempts.push(input);
    if (attempts.length === 1) throw new Error("lost acknowledgement");
  });
  try {
    await bridge.recordTranscript("user", "查一下今天的变更");
    const failed = await bridge.delegateTask("查一下今天的变更", undefined, { itemId: "item-nav" });
    assert.equal(failed.dispatched, false);
    surface = { kind: "page", id: "p-2" };
    bridge.handleLiveEvent(channelMessageEvent({ id: "other", kind: "user", body: "Hello" }));
    await bridge.recordTranscript("user", "稍等");
    assert.notEqual(posted[0].messageId, posted[1].messageId);
    const retried = await bridge.retryHandoff(failed.handoffId);
    assert.equal(retried.dispatched, true);
    assert.deepEqual(attempts[1], attempts[0]);
  } finally { bridge.dispose(); }
});
