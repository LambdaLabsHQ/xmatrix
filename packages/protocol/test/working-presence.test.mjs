import assert from "node:assert/strict";
import { test } from "node:test";
import {
  HUMAN_WORKING_PRESENCE_TTL_MS,
  WORKING_PRESENCE_VERBS,
  isActiveWorkingPresenceVerb,
  parseWorkingPresenceInput,
  parseWorkingPresenceRecord,
  workingPresenceActorKey,
  workingPresenceFromLiveFrame,
  workingPresenceFromRuntimeWaiting,
} from "../dist/index.js";

test("parseWorkingPresenceInput accepts valid payloads, unknown future verbs, and rejects malformed ones", () => {
  assert.equal(HUMAN_WORKING_PRESENCE_TTL_MS, 60_000);
  assert.deepEqual(
    parseWorkingPresenceInput({
      verb: "editing",
      blockId: "msg-42",
      object: "Section 2",
      since: 1_700_000_000_000,
    }),
    { verb: "editing", blockId: "msg-42", object: "Section 2", since: 1_700_000_000_000 },
  );
  assert.deepEqual(
    parseWorkingPresenceInput({
      verb: "waiting",
      blockId: "msg-50",
      object: "approval",
      waitingOn: { kind: "user", id: "user-daniel" },
      since: 1_700_000_001_000,
    }),
    {
      verb: "waiting",
      blockId: "msg-50",
      object: "approval",
      waitingOn: { kind: "user", id: "user-daniel" },
      since: 1_700_000_001_000,
    },
  );
  // Forward-compatibility: unknown future verbs must parse cleanly and count as active working.
  const futureVerb = parseWorkingPresenceInput({ verb: "speaking", blockId: "msg-99", since: 1_700_000_002_000 });
  assert.deepEqual(futureVerb, { verb: "speaking", blockId: "msg-99", since: 1_700_000_002_000 });
  assert.equal(WORKING_PRESENCE_VERBS.includes("speaking"), false);
  assert.equal(isActiveWorkingPresenceVerb("speaking"), true);
  assert.equal(isActiveWorkingPresenceVerb("idle"), false);

  assert.deepEqual(parseWorkingPresenceInput({ verb: "idle" }), { verb: "idle" });
  assert.equal(parseWorkingPresenceInput({ verb: "UPPER_INVALID" }), undefined);
  assert.equal(parseWorkingPresenceInput({ verb: "has space" }), undefined);
  assert.equal(parseWorkingPresenceInput({ verb: "editing", blockId: " bad " }), undefined);
  assert.equal(parseWorkingPresenceInput({ verb: "editing", object: "line1\nline2" }), undefined);
  assert.equal(parseWorkingPresenceInput({ verb: "waiting", waitingOn: { kind: "robot" } }), undefined);
  assert.equal(parseWorkingPresenceInput({ verb: "editing", since: -1 }), undefined);
});

test("parseWorkingPresenceRecord validates full actor, waitingOn, unknown verbs, and timestamp", () => {
  const expected = {
    actor: { kind: "user", id: "user-1", name: "Daniel" },
    blockId: "msg-7",
    verb: "reading",
    since: 1_700_000_000_000,
  };
  const record = parseWorkingPresenceRecord(expected);
  assert.deepEqual(record, expected);
  assert.equal(workingPresenceActorKey(record.actor), "user:user-1");

  const unknownVerbRecord = parseWorkingPresenceRecord({
    actor: { kind: "agent", id: "inst-1" },
    blockId: "msg-8",
    verb: "reviewing",
    since: 1_700_000_003_000,
  });
  assert.equal(unknownVerbRecord?.verb, "reviewing");
  assert.equal(isActiveWorkingPresenceVerb(unknownVerbRecord.verb), true);

  assert.equal(parseWorkingPresenceRecord({ actor: { kind: "user", id: "user-1" }, verb: "reading" }), undefined);
  assert.equal(parseWorkingPresenceRecord({ actor: { kind: "bot", id: "b-1" }, verb: "reading", since: 1 }), undefined);
});

test("workingPresenceFromLiveFrame follows explicit → anchor → reply → work → replyTo priority", () => {
  const editing = workingPresenceFromLiveFrame({
    instanceId: "inst-1",
    state: "writing",
    anchorMessageId: "old-msg-1",
    workMessageId: "work-1",
    replyToMessageId: "req-9",
  }, 5_000, "claude:7");
  assert.deepEqual(editing, {
    actor: { kind: "agent", id: "inst-1", name: "claude:7" },
    blockId: "old-msg-1",
    verb: "editing",
    since: 5_000,
  });

  // Active streaming reply prefers replyMessageId over any stale anchorMessageId.
  const writingReply = workingPresenceFromLiveFrame({
    instanceId: "inst-1",
    state: "writing",
    anchorMessageId: "old-trigger-1",
    replyMessageId: "reply-new-2",
    workMessageId: "work-1",
    replyToMessageId: "req-9",
  }, 5_200, "claude:7");
  assert.deepEqual(writingReply, {
    actor: { kind: "agent", id: "inst-1", name: "claude:7" },
    blockId: "reply-new-2",
    verb: "writing",
    since: 5_200,
  });

  // In-place edit stream prefers editMessageId and resolves verb to editing.
  const editStream = workingPresenceFromLiveFrame({
    instanceId: "inst-1",
    state: "writing",
    editMessageId: "target-edit-3",
    anchorMessageId: "old-trigger-1",
  }, 5_400, "claude:7");
  assert.deepEqual(editStream, {
    actor: { kind: "agent", id: "inst-1", name: "claude:7" },
    blockId: "target-edit-3",
    verb: "editing",
    since: 5_400,
  });

  // Tool frames prefer the growing workMessageId over triggering replyToMessageId.
  const tool = workingPresenceFromLiveFrame({
    instanceId: "inst-1",
    state: "tool",
    toolName: "Bash",
    toolDetail: "pnpm test",
    workMessageId: "work-1",
    replyToMessageId: "req-9",
  }, 6_000);
  assert.deepEqual(tool, {
    actor: { kind: "agent", id: "inst-1" },
    blockId: "work-1",
    verb: "tool",
    object: "Bash · pnpm test",
    since: 6_000,
  });

  // Triggering message id is the final fallback when workMessageId is absent.
  const fallback = workingPresenceFromLiveFrame({
    instanceId: "inst-1",
    state: "thinking",
    replyToMessageId: "req-9",
  }, 6_100);
  assert.equal(fallback.blockId, "req-9");

  const explicit = workingPresenceFromLiveFrame({
    instanceId: "inst-1",
    state: "tool",
    toolName: "Bash",
    toolDetail: "pnpm test",
    workMessageId: "work-1",
    workingPresence: {
      blockId: "req-explicit",
      verb: "waiting",
      object: "CI",
      waitingOn: { kind: "ci", id: "run-123" },
      since: 4_000,
    },
  }, 6_500, "claude:7");
  assert.deepEqual(explicit, {
    actor: { kind: "agent", id: "inst-1", name: "claude:7" },
    blockId: "req-explicit",
    verb: "waiting",
    object: "CI",
    waitingOn: { kind: "ci", id: "run-123" },
    since: 4_000,
  });

  const idleResting = workingPresenceFromLiveFrame({
    instanceId: "inst-1",
    state: "idle",
    anchorMessageId: "old-msg-1",
  }, 7_000);
  assert.deepEqual(idleResting, {
    actor: { kind: "agent", id: "inst-1" },
    blockId: "old-msg-1",
    verb: "idle",
    since: 7_000,
  });

  const idleUnanchored = workingPresenceFromLiveFrame({
    instanceId: "inst-1",
    state: "idle",
  }, 7_500);
  assert.deepEqual(idleUnanchored, {
    actor: { kind: "agent", id: "inst-1" },
    verb: "idle",
    since: 7_500,
  });
});

test("workingPresenceFromRuntimeWaiting maps runtime waiting into structured waitingOn", () => {
  const ciWait = workingPresenceFromRuntimeWaiting(
    { kind: "agent", id: "inst-1", name: "claude:7" },
    { kind: "background", label: "GitHub CI checks", sinceMillis: 9_000 },
    { blockId: "msg-10" },
  );
  assert.deepEqual(ciWait, {
    actor: { kind: "agent", id: "inst-1", name: "claude:7" },
    blockId: "msg-10",
    verb: "waiting",
    object: "GitHub CI checks",
    waitingOn: { kind: "ci" },
    since: 9_000,
  });

  const userWait = workingPresenceFromRuntimeWaiting(
    { kind: "agent", id: "inst-1" },
    { kind: "tool", label: "confirm", sinceMillis: 9_500 },
    { waitingOn: { kind: "user", id: "user-daniel" }, object: "approval" },
  );
  assert.deepEqual(userWait, {
    actor: { kind: "agent", id: "inst-1" },
    verb: "waiting",
    object: "approval",
    waitingOn: { kind: "user", id: "user-daniel" },
    since: 9_500,
  });
});
