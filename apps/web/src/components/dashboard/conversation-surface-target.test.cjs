const test = require("node:test");
const assert = require("node:assert/strict");
require("./typescript-require.cjs").installTypeScriptRequire();

const {
  resolveConversationSurfaceTarget,
  surfaceBoundChannel,
  surfaceTailCommitResetKey,
  surfaceTailDraftKey,
} = require("./conversation-surface-target.ts");

const PREV_CHANNEL = { id: "ch-prev", spaceId: "space-1", name: "previous", mode: "open" };
const NEW_CHANNEL = { id: "ch-new", spaceId: "space-1", name: "fresh", mode: "open" };

test("draft_new_flow carries no channel reference even when a previous channel remains selected for Escape return", () => {
  const target = resolveConversationSurfaceTarget({
    isMainDraftChannel: true,
    draftSession: { key: "draft-ch:3", adoptedChannelId: null },
    selectedChannel: PREV_CHANNEL,
  });
  assert.deepEqual(target, { kind: "draft_new_flow", sessionKey: "draft-ch:3" });
  assert.equal("channel" in target, false);
  assert.equal(surfaceBoundChannel(target), null);
  assert.equal(surfaceTailCommitResetKey(target), "draft-ch:3");
  assert.equal(surfaceTailDraftKey(target, 7), "draft-ch:3");
});

test("adopted_new_flow preserves the exact sessionKey while binding the newly created channel", () => {
  const target = resolveConversationSurfaceTarget({
    isMainDraftChannel: false,
    draftSession: { key: "draft-ch:3", adoptedChannelId: NEW_CHANNEL.id },
    selectedChannel: NEW_CHANNEL,
  });
  assert.deepEqual(target, { kind: "adopted_new_flow", sessionKey: "draft-ch:3", channel: NEW_CHANNEL });
  assert.equal(surfaceBoundChannel(target), NEW_CHANNEL);
  assert.equal(surfaceTailCommitResetKey(target), "draft-ch:3");
  assert.equal(surfaceTailDraftKey(target, 2), "draft-ch:3");
});

test("switching away from an adopted channel drops into existing_channel without reusing the draft session key", () => {
  const target = resolveConversationSurfaceTarget({
    isMainDraftChannel: false,
    draftSession: { key: "draft-ch:3", adoptedChannelId: NEW_CHANNEL.id },
    selectedChannel: PREV_CHANNEL,
  });
  assert.deepEqual(target, { kind: "existing_channel", channel: PREV_CHANNEL });
  assert.equal(surfaceBoundChannel(target), PREV_CHANNEL);
  assert.equal(surfaceTailCommitResetKey(target), PREV_CHANNEL.id);
  assert.equal(surfaceTailDraftKey(target, 4), "tail:ch-prev:4");
});

test("empty surface carries no channel and uses tail:none", () => {
  const target = resolveConversationSurfaceTarget({
    isMainDraftChannel: false,
    draftSession: null,
    selectedChannel: null,
  });
  assert.deepEqual(target, { kind: "empty" });
  assert.equal(surfaceBoundChannel(target), null);
  assert.equal(surfaceTailCommitResetKey(target), undefined);
  assert.equal(surfaceTailDraftKey(target, 0), "tail:none");
});
