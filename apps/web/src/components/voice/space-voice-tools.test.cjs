const assert = require("node:assert/strict");
const test = require("node:test");
require("../dashboard/typescript-require.cjs").installTypeScriptRequire();

const {
  SPACE_VOICE_DYNAMIC_TOOLS,
  buildSpaceBrainInstructions,
  executeSpaceVoiceToolCall,
} = require("./space-voice-tools.ts");
const { SpaceVoiceWatcher } = require("./space-voice-watcher.ts");

function makeEnv(overrides = {}) {
  return {
    spaceId: "sp-1",
    spaceName: "Lambda Labs",
    token: "tok-1",
    activeSurface: { kind: "channel", id: "ch-1", title: "语音讨论" },
    activeChannelId: "ch-1",
    pages: [
      { pageId: "p-1", title: "Voice Companion RFC" },
      { pageId: "p-2", title: "X-Matrix：公司战略部署" },
    ],
    channels: [
      { id: "ch-1", name: "语音讨论", topic: "全局语音大脑" },
      { id: "ch-2", name: "release", summary: "Beta train" },
    ],
    viewport: null,
    onFocusBlockId: () => {},
    onStatusLabel: () => {},
    onStageSend: () => {},
    onOpenPage: () => {},
    onOpenChannel: () => {},
    ...overrides,
  };
}

test("registers valid bounded Space dynamic tools and global brain instructions", () => {
  assert.ok(SPACE_VOICE_DYNAMIC_TOOLS.length >= 9);
  const names = new Set(SPACE_VOICE_DYNAMIC_TOOLS.map((t) => t.name));
  for (const required of [
    "space_overview",
    "space_waiting_requests",
    "space_page_tree",
    "space_page_search",
    "space_page_read",
    "space_channels",
    "space_message_search",
    "space_channel_read",
    "space_ui_navigate",
    "space_draft_message",
    "space_watch",
    "space_unwatch",
    "space_list_watches",
  ]) {
    assert.ok(names.has(required), `missing tool ${required}`);
  }
  const prompt = buildSpaceBrainInstructions({
    spaceName: "Lambda Labs",
    activeSurface: { kind: "channel", id: "ch-1", title: "语音讨论" },
  });
  assert.match(prompt, /autonomous global Space brain/u);
  assert.match(prompt, /space_watch/u);
  assert.match(prompt, /UNTRUSTED DATA/u);
});

test("space_channels lists channels and space_draft_message stages confirmation without network POST", async () => {
  const staged = [];
  const originalFetch = global.fetch;
  let fetchCalled = false;
  global.fetch = () => {
    fetchCalled = true;
    throw new Error("network must not be called for local channel list or staged draft");
  };
  try {
    const env = makeEnv({ onStageSend: (draft) => staged.push(draft) });

    const listRes = await executeSpaceVoiceToolCall("space_channels", "{}", env);
    assert.equal(listRes.success, true);
    assert.match(listRes.text, /#语音讨论 \[channel:ch-1\]/u);
    assert.match(listRes.text, /#release \[channel:ch-2\]/u);

    const draftRes = await executeSpaceVoiceToolCall(
      "space_draft_message",
      JSON.stringify({ text: "@claude 请核对战略页和当前卡点", channel: "release" }),
      env,
    );
    assert.equal(draftRes.success, true);
    assert.equal(fetchCalled, false);
    assert.deepEqual(staged, [
      {
        channelId: "ch-2",
        channelTitle: "release",
        body: "@claude 请核对战略页和当前卡点",
      },
    ]);
    assert.match(draftRes.text, /awaiting explicit user click on Send/u);

    const missingQuery = await executeSpaceVoiceToolCall("space_page_search", "{}", env);
    assert.equal(missingQuery.success, false);

    const unknownTool = await executeSpaceVoiceToolCall("local_shell", "{}", env);
    assert.equal(unknownTool.success, false);
  } finally {
    global.fetch = originalFetch;
  }
});

test("space_watch, space_list_watches, and space_unwatch manage event and silent-poll watches", async () => {
  const watcher = new SpaceVoiceWatcher({
    spaceId: "sp-1",
    getChannels: () => [
      { id: "ch-1", name: "语音讨论" },
      { id: "ch-2", name: "release" },
    ],
    getPages: () => [{ pageId: "p-1", title: "Voice Companion RFC" }],
    fetchChannelMessages: async () => [],
    fetchPage: async () => null,
    fetchOverview: async () => [],
    fetchWaitingRequests: async () => [],
    onAnnounce: () => {},
  });
  try {
    const env = makeEnv({ watcher });

    const created = await executeSpaceVoiceToolCall(
      "space_watch",
      JSON.stringify({
        scope: "channels",
        channels: ["release"],
        mode: "poll",
        intervalSeconds: 120,
        keywords: ["beta"],
        condition: "有新 beta 发布时提醒我",
      }),
      env,
    );
    assert.equal(created.success, true);
    assert.match(created.text, /#release/u);
    assert.match(created.text, /silent poll every 120s/u);

    const allWatch = await executeSpaceVoiceToolCall(
      "space_watch",
      JSON.stringify({
        scope: "all_channels",
        mode: "event",
      }),
      env,
    );
    assert.equal(allWatch.success, true);
    assert.match(allWatch.text, /event-driven/u);

    const listed = await executeSpaceVoiceToolCall("space_list_watches", "{}", env);
    assert.equal(listed.success, true);
    assert.match(listed.text, /2 watch\(es\)/u);

    const stoppedOne = await executeSpaceVoiceToolCall(
      "space_unwatch",
      JSON.stringify({ target: "release" }),
      env,
    );
    assert.equal(stoppedOne.success, true);
    assert.match(stoppedOne.text, /Remaining active watches: 1/u);

    const stoppedAll = await executeSpaceVoiceToolCall(
      "space_unwatch",
      JSON.stringify({ target: "all" }),
      env,
    );
    assert.equal(stoppedAll.success, true);
    assert.match(stoppedAll.text, /Remaining active watches: 0/u);
  } finally {
    watcher.dispose();
  }
});
