import assert from "node:assert/strict";
import test from "node:test";
import {
  BLOCK_FOLD_KINDS,
  decideVoiceBlockPlacement,
  deriveVoiceBlockSummary,
  formatVoiceDuration,
  isVoiceTranscriptBlock,
  normalizeBlockFold,
  normalizeVoiceBlockMetadata,
  parseVoiceTranscriptBlock,
  VOICE_BLOCK_METADATA_KEY,
  voiceBlockOf,
} from "../dist/index.js";

test("block-fold supports voice fold kind", () => {
  assert.ok(BLOCK_FOLD_KINDS.includes("voice"));
  const fold = normalizeBlockFold({
    defaultCollapsed: true,
    summary: "Login refactor discussion · 4 turns",
    kind: "voice",
  });
  assert.deepEqual(fold, {
    defaultCollapsed: true,
    summary: "Login refactor discussion · 4 turns",
    kind: "voice",
  });
});

test("voiceBlock metadata normalization validates fields and strips invalid values", () => {
  const valid = normalizeVoiceBlockMetadata({
    callId: "call-123",
    mode: "channel",
    segmentIndex: 2,
    startedAt: "2026-12-18T18:00:00.000Z",
    anchorMessageId: "msg-anchor-1",
    participantName: "Daniel",
  });
  assert.deepEqual(valid, {
    callId: "call-123",
    mode: "channel",
    segmentIndex: 2,
    startedAt: "2026-12-18T18:00:00.000Z",
    anchorMessageId: "msg-anchor-1",
    participantName: "Daniel",
  });

  assert.equal(normalizeVoiceBlockMetadata({ callId: "", startedAt: "2026-12-18T18:00:00.000Z" }), undefined);
  assert.equal(normalizeVoiceBlockMetadata({ callId: "call-1", startedAt: "not-a-date" }), undefined);
  assert.deepEqual(
    voiceBlockOf({ [VOICE_BLOCK_METADATA_KEY]: { callId: "c1", mode: "unknown", segmentIndex: 0, startedAt: "2026-12-18T18:00:00.000Z" } }),
    { callId: "c1", mode: "global", segmentIndex: 1, startedAt: "2026-12-18T18:00:00.000Z" },
  );
});

test("parseVoiceTranscriptBlock parses structured and legacy voice transcript blocks", () => {
  const body = [
    "**Voice transcript**",
    "",
    "- _… earlier turns omitted_",
    "- **You**: 我们先看一下登录重构方案",
    "- **Voice**: 好的，我先梳理一下现有逻辑。",
    "补充一条细节",
  ].join("\n");

  assert.equal(isVoiceTranscriptBlock({ body }), true);
  assert.equal(isVoiceTranscriptBlock({ body: "Regular prose message" }), false);

  const parsed = parseVoiceTranscriptBlock({
    body,
    metadata: {
      voiceBlock: {
        callId: "call-1",
        mode: "channel",
        segmentIndex: 1,
        startedAt: "2026-12-18T18:00:00.000Z",
      },
    },
  });
  assert.ok(parsed);
  assert.equal(parsed.omittedEarlier, true);
  assert.equal(parsed.metadata?.mode, "channel");
  assert.deepEqual(parsed.turns, [
    { role: "user", speaker: "You", text: "我们先看一下登录重构方案" },
    { role: "assistant", speaker: "Voice", text: "好的，我先梳理一下现有逻辑。\n补充一条细节" },
  ]);
});

test("deriveVoiceBlockSummary prefers first user turn and formats duration/segments", () => {
  const turns = [
    { role: "assistant", text: "你好，有什么可以帮你？" },
    { role: "user", text: "把登录 token 刷新逻辑改成静默续期" },
    { role: "assistant", text: "收到，已经交办给频道里的 Agent。" },
  ];
  assert.equal(
    deriveVoiceBlockSummary(turns, { segmentIndex: 1, durationMs: 85_000 }),
    "把登录 token 刷新逻辑改成静默续期 · 1m 25s",
  );
  assert.equal(
    deriveVoiceBlockSummary(turns, { segmentIndex: 2 }),
    "Part 2 · 把登录 token 刷新逻辑改成静默续期 · 3 turns",
  );
  assert.equal(formatVoiceDuration(3_720_000), "1h 02m");
});

test("decideVoiceBlockPlacement accumulates at frontier and seals on external write, anchor change, or silence gap", () => {
  const created = decideVoiceBlockPlacement({
    activeBlock: null,
    externalWriteSinceActiveBlock: false,
    nowMs: 1_000,
  });
  assert.deepEqual(created, { action: "create_new", segmentIndex: 1 });

  const inPlace = decideVoiceBlockPlacement({
    activeBlock: { messageId: "m-1", segmentIndex: 1, lastTurnAt: 1_000 },
    externalWriteSinceActiveBlock: false,
    nowMs: 30_000,
  });
  assert.deepEqual(inPlace, { action: "update_in_place", messageId: "m-1" });

  const onExternalWrite = decideVoiceBlockPlacement({
    activeBlock: { messageId: "m-1", segmentIndex: 1, lastTurnAt: 30_000 },
    externalWriteSinceActiveBlock: true,
    nowMs: 35_000,
  });
  assert.deepEqual(onExternalWrite, {
    action: "seal_and_create",
    sealMessageId: "m-1",
    nextSegmentIndex: 2,
    reason: "external_write",
  });

  const onAnchorChange = decideVoiceBlockPlacement({
    activeBlock: { messageId: "m-2", segmentIndex: 2, lastTurnAt: 35_000 },
    externalWriteSinceActiveBlock: false,
    explicitAnchorMessageId: "m-doc-4",
    nowMs: 40_000,
  });
  assert.deepEqual(onAnchorChange, {
    action: "seal_and_create",
    sealMessageId: "m-2",
    nextSegmentIndex: 3,
    underMessageId: "m-doc-4",
    reason: "anchor_changed",
  });

  const onSilenceGap = decideVoiceBlockPlacement({
    activeBlock: { messageId: "m-3", segmentIndex: 3, lastTurnAt: 40_000 },
    externalWriteSinceActiveBlock: false,
    nowMs: 250_000,
  });
  assert.deepEqual(onSilenceGap, {
    action: "seal_and_create",
    sealMessageId: "m-3",
    nextSegmentIndex: 4,
    reason: "silence_gap",
  });
});
