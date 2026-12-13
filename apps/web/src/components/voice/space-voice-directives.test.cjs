const assert = require("node:assert/strict");
const test = require("node:test");
require("../dashboard/typescript-require.cjs").installTypeScriptRequire();

const { executeSpaceVoiceDirectives } = require("./space-voice-directives.ts");

test("[[send]] stages a draft for explicit user confirmation and never posts directly", async () => {
  const staged = [];
  const statuses = [];
  const originalFetch = global.fetch;
  let fetchCalled = false;
  global.fetch = () => {
    fetchCalled = true;
    throw new Error("network send must not occur before explicit user confirmation");
  };
  try {
    const result = await executeSpaceVoiceDirectives(
      [{ kind: "send", text: "@claude check production logs" }],
      {
        spaceId: "sp-1",
        spaceName: "Lambda Labs",
        token: "tok-1",
        activeSurface: { kind: "channel", id: "ch-1", title: "语音讨论" },
        activeChannelId: "ch-1",
        focusedBlockId: "msg-42",
        pages: [],
        channels: [{ id: "ch-1", name: "语音讨论" }],
        viewport: null,
        onFocusBlockId: () => {},
        onStatusLabel: (label) => statuses.push(label),
        onStageSend: (draft) => staged.push(draft),
        onOpenPage: () => {},
        onOpenChannel: () => {},
      },
    );

    assert.equal(fetchCalled, false, "must not call network POST without user click");
    assert.equal(result.executed, true);
    assert.deepEqual(staged, [
      {
        channelId: "ch-1",
        channelTitle: "语音讨论",
        body: "@claude check production logs",
        underMessageId: "msg-42",
      },
    ]);
    assert.match(result.replyParts[0], /awaiting explicit user confirmation/u);
    assert.match(statuses[0], /Confirm send to #语音讨论/u);
  } finally {
    global.fetch = originalFetch;
  }
});

test("[[agent:...]] delegates directly to the Voice channel Agent and [[open_voice_channel]] opens the Voice channel", async () => {
  const delegated = [];
  let openedVoiceChannel = false;
  const result = await executeSpaceVoiceDirectives(
    [
      { kind: "agent", task: "新建一个叫语音测试的频道并更新文档" },
      { kind: "open_voice_channel" },
    ],
    {
      spaceId: "sp-1",
      spaceName: "Lambda Labs",
      token: "tok-1",
      activeSurface: { kind: "page", id: "p-1", title: "Voice Companion RFC" },
      activeChannelId: null,
      pages: [],
      channels: [],
      viewport: null,
      onFocusBlockId: () => {},
      onStatusLabel: () => {},
      onStageSend: () => {},
      onOpenPage: () => {},
      onOpenChannel: () => {},
      onOpenVoiceChannel: () => {
        openedVoiceChannel = true;
        return { ok: true, label: "Opened Voice channel #voice-test" };
      },
      onDelegateToAgent: async (task) => {
        delegated.push(task);
        return { dispatched: true, summary: "Handed off to the real xMatrix Agent." };
      },
    },
  );
  assert.equal(result.executed, true);
  assert.equal(result.viewportMoved, true);
  assert.deepEqual(delegated, ["新建一个叫语音测试的频道并更新文档"]);
  assert.equal(openedVoiceChannel, true);
  assert.deepEqual(result.replyParts, ["Opened Voice channel #voice-test"]);
});

test("an unresolved, ambiguous or restricted watch target never widens to a Space subscription", async () => {
  const watches = [];
  const env = {
    pages: [{ pageId: "p", title: "Private", accessMode: "restricted" }],
    channels: [
      { id: "one", name: "Release Team", mode: "open" },
      { id: "two", name: "Release Notes", mode: "open" },
    ],
    onStatusLabel() {},
    watcher: { async addWatch(input) { watches.push(input); return { label: "ok" }; } },
  };
  for (const target of ["Missing", "Release", "Private", "Space travel"]) {
    const result = await executeSpaceVoiceDirectives([{ kind: "watch", target }], env);
    assert.equal(result.executed, false);
  }
  assert.equal(watches.length, 0);
  for (const target of ["#Release Team", "space"]) {
    await executeSpaceVoiceDirectives([{ kind: "watch", target }], env);
  }
  assert.deepEqual(watches.map((w) => w.scope), ["channels", "space"]);
  assert.equal(watches[0].channels[0].id, "one");
});

test("[[end_call]] invokes onEndCall without emitting a delegation reply that would trigger another turn", async () => {
  let endCalls = 0;
  const result = await executeSpaceVoiceDirectives([{ kind: "end_call" }], {
    spaceId: "sp-1",
    spaceName: "Lambda Labs",
    token: "tok-1",
    activeSurface: { kind: "space", id: "sp-1", title: "Lambda Labs" },
    activeChannelId: null,
    pages: [],
    channels: [],
    viewport: null,
    onFocusBlockId: () => {},
    onStatusLabel: () => {},
    onStageSend: () => {},
    onOpenPage: () => {},
    onOpenChannel: () => {},
    onEndCall: () => {
      endCalls += 1;
    },
  });
  assert.equal(endCalls, 1);
  assert.equal(result.executed, true);
  assert.equal(result.viewportMoved, false);
  assert.deepEqual(result.replyParts, []);
});
