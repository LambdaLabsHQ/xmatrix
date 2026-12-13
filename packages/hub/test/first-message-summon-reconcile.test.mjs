import assert from "node:assert/strict";
import { test } from "node:test";
import { firstMessageSummonId, MessageAuthorityError } from "@xmatrix/db";

import { reconcileFirstMessageSummons } from "../src/first-message-summon-reconcile.ts";

/** A shard whose due read returns `due`; the read itself is covered against PostgreSQL. */
const shard = due => ({ transaction: async () => due });

// The request that sent a new conversation's first message ran its decision
// and summon in a background budget that ended first (2026-10-17: the summon
// appended 27s in, and its launch was cut off at 30s with nothing retrying it).
test("a first message whose summon its request never finished is finished by its Channel's coordinator", async () => {
  const calls = [];
  const ports = {
    exists: async () => false,
    summon: async input => { calls.push(["summon", input.messageId, input.harness, input.actorUserId]); },
    start: async input => { calls.push(["start", input.messageId, input.body, input.senderKind, input.actorUserId]); },
    readBody: async (_env, input) => input.messageId === "gone" ? undefined
      : { body: "how is our iOS review going", authorKind: "user" },
  };
  await reconcileFirstMessageSummons({}, shard([
    { messageId: "decided", authorUserId: "author", harness: "claude" },
    { messageId: "undecided", authorUserId: "author" },
    { messageId: "gone", authorUserId: "author" },
  ]), "channel", ports);
  assert.deepEqual(calls, [
    ["summon", "decided", "claude", "author"],
    ["start", "undecided", "how is our iOS review going", "user", "author"],
  ], "a decided harness is summoned as the author; an undecided message is decided again from its own body");
});

test("one first message that cannot be summoned does not hold back the rest", async () => {
  const summoned = [];
  await reconcileFirstMessageSummons({}, shard([
    { messageId: "refused", authorUserId: "author", harness: "codex" },
    { messageId: "next", authorUserId: "author", harness: "claude" },
  ]), "channel", {
    exists: async () => false,
    summon: async input => {
      if (input.messageId === "refused") throw new Error("coordinator unavailable");
      summoned.push(input.messageId);
    },
    start: async () => assert.fail("nothing is undecided"),
    readBody: async () => assert.fail("nothing is undecided"),
  });
  assert.deepEqual(summoned, ["next"]);
});

test("recovering a committed summon replays its complete declaration as the original author", async () => {
  const pending = { messageId: "m-1", authorUserId: "author", harness: "codex" };
  const body = "@codex machine:host model:fast effort:medium repo:org/repo";
  const calls = [];
  await reconcileFirstMessageSummons({}, shard([pending]), "channel", {
    exists: async (_env, input) => { calls.push(input); return true; },
    readSummon: async (_env, input) => {
      calls.push(input);
      return { body, entityVersion: 1 };
    },
    summon: async input => calls.push(input),
  });
  assert.deepEqual(calls, [
    { channelId: "channel", messageId: firstMessageSummonId("m-1"), principal: { kind: "user", id: "author" } },
    { channelId: "channel", blockId: firstMessageSummonId("m-1"), principal: { kind: "user", id: "author" } },
    { env: {}, channelId: "channel", messageId: "m-1", actorUserId: "author", harness: "codex", declaration: body },
  ]);
});

test("an unavailable, withdrawn or forbidden summon does not degrade to a bare launch", async () => {
  for (const code of ["edited", "message_not_found", "message_recalled", "message_deleted", "channel_read_forbidden", "unavailable"]) {
    const calls = [];
    await reconcileFirstMessageSummons({}, shard([{ messageId: "m-1", authorUserId: "author", harness: "codex" }]),
      "channel", {
        exists: async () => true,
        readSummon: async () => {
          if (code === "edited") return { entityVersion: 2, body: "@other" };
          throw new MessageAuthorityError(code, 409, "blocked");
        },
        summon: async input => calls.push(input),
      });
    assert.deepEqual(calls, []);
  }
});
