import assert from "node:assert/strict";
import test from "node:test";
import { MessageAuthorityError } from "@xmatrix/db";
import { isBlockRevisionsEnabled } from "../src/block-revision-flag";
import { dispatchProductBlockRevisionCommand } from "../src/product-block-revision-command";
import {
  productMessageControlFinishesBeforeResponse,
  productMessageWakesRestingInstances,
} from "../src/product-message-post-commit";
import {
  agentChannelMessageDeliveryIntent,
  shouldResolveDefaultWorkTarget,
} from "../src/runtime-transport/channel-message-frame";
import { connectorForCommand } from "../src/connectors/registry";
import { releaseChannelForVersion } from "../../../scripts/deploy-config.mjs";

test("block revision feature flag defaults ON on beta, OFF on stable/production, and honors explicit kill-switch", () => {
  assert.equal(isBlockRevisionsEnabled({ XMATRIX_RELEASE_CHANNEL: "beta" }), true);
  assert.equal(isBlockRevisionsEnabled({ XMATRIX_RELEASE_CHANNEL: "stable" }), false);
  assert.equal(isBlockRevisionsEnabled({}), false);
  assert.equal(
    isBlockRevisionsEnabled({ XMATRIX_RELEASE_CHANNEL: "beta", BLOCK_REVISIONS_ENABLED: "false" }),
    false,
  );
  assert.equal(
    isBlockRevisionsEnabled({ XMATRIX_RELEASE_CHANNEL: "stable", BLOCK_REVISIONS_ENABLED: "true" }),
    true,
  );
  assert.equal(releaseChannelForVersion("4.16.1-beta.90"), "beta");
  assert.equal(releaseChannelForVersion("4.16.1"), "stable");
  assert.equal(releaseChannelForVersion("1.0.0"), "stable");
});

test("REPL @x:history and @x:undo do not wake Agents, do not hit X connector, and finish before HTTP response", () => {
  for (const body of ["@x:history blk-1", "@x:undo blk-1 v2", "/history blk-1", "/undo blk-1"]) {
    assert.equal(productMessageControlFinishesBeforeResponse(body), true, body);
    assert.equal(productMessageWakesRestingInstances(body), false, body);
    assert.equal(
      shouldResolveDefaultWorkTarget({
        body,
        messageId: "cmd-1",
        messageKind: "xmatrix.message.text",
        senderKind: "user",
      }),
      false,
      body,
    );
    assert.equal(
      agentChannelMessageDeliveryIntent(
        {
          messageId: "cmd-1",
          channelId: "ch-1",
          sequence: 1,
          body,
          from: { kind: "user", id: "u-1", label: "Ada" },
          sentAt: "2026-12-02T09:00:00.000Z",
        },
        { agentName: "claude", instanceId: "inst-1", channelInstanceId: "1" },
      ),
      "context",
      body,
    );
    assert.equal(connectorForCommand(body), undefined, body);
  }
});

test("dispatchProductBlockRevisionCommand writes clear [result] receipts for disabled, history, undo, conflict, and forbidden", async () => {
  const recorded = [];
  const recordResult = async (_env, payload) => {
    recorded.push(payload);
  };
  const runCmd = (overrides, deps = {}) =>
    dispatchProductBlockRevisionCommand(
      {
        env: { XMATRIX_RELEASE_CHANNEL: "beta" },
        channelId: "ch-1",
        messageId: "cmd-default",
        actorUserId: "u-1",
        senderKind: "user",
        senderId: "u-1",
        command: { kind: "undo", blockId: "blk-1" },
        ...overrides,
      },
      { recordResult, ...deps },
    );

  // 1. Flag OFF stops cleanly without touching DB history/undo.
  let touched = false;
  const disabled = await runCmd(
    {
      env: { XMATRIX_RELEASE_CHANNEL: "beta", BLOCK_REVISIONS_ENABLED: "false" },
      messageId: "cmd-disabled",
      command: { kind: "history", blockId: "blk-1" },
    },
    {
      history: async () => { touched = true; throw new Error("should not call"); },
      undo: async () => { touched = true; throw new Error("should not call"); },
    },
  );
  assert.equal(touched, false);
  assert.equal(disabled.code, "block_revisions_disabled");

  // 2. History receipt formatting.
  const historyRes = await runCmd(
    { messageId: "cmd-hist", command: { kind: "history", blockId: "blk-1", limit: 5 } },
    {
      history: async () => ({
        blockId: "blk-1",
        channelId: "ch-1",
        homeContainerId: "ch-1",
        currentVersion: 2,
        recalledAt: null,
        revisions: [
          {
            spaceId: "sp-1",
            blockId: "blk-1",
            revision: 2,
            kind: "edit",
            contentHash: "h2",
            body: "edited text",
            basedOnRevision: 1,
            authors: [{ kind: "user", id: "u-1" }],
            createdAt: "2026-12-02T09:01:00.000Z",
            updatedAt: "2026-12-02T09:01:00.000Z",
          },
          {
            spaceId: "sp-1",
            blockId: "blk-1",
            revision: 1,
            kind: "create",
            contentHash: "h1",
            body: "initial text",
            basedOnRevision: null,
            authors: [{ kind: "user", id: "u-1" }],
            createdAt: "2026-12-02T09:00:00.000Z",
            updatedAt: "2026-12-02T09:00:00.000Z",
          },
        ],
      }),
    },
  );
  assert.equal(historyRes.code, "block_history");
  assert.match(historyRes.text, /v2 \[edit <- v1\]/u);
  assert.match(historyRes.text, /v1 \[create\]/u);

  // 3. Undo success passes expectedEntityVersion and returns restore receipt.
  let seenUndoInput;
  const undoRes = await runCmd(
    { messageId: "cmd-undo", command: { kind: "undo", blockId: "blk-1", expectedVersion: 2 } },
    {
      undo: async (_env, _ch, input) => {
        seenUndoInput = input;
        return { restoredFromRevision: 1, entityVersion: 3 };
      },
    },
  );
  assert.equal(seenUndoInput.expectedEntityVersion, 2);
  assert.equal(undoRes.code, "block_undo_restored");
  assert.match(undoRes.text, /from v1 \(now v3\)/u);

  // 4. Concurrent conflict receipt (409 block_undo_conflict).
  const conflictRes = await runCmd(
    { messageId: "cmd-conflict", command: { kind: "undo", blockId: "blk-1", expectedVersion: 2 } },
    {
      undo: async () => {
        throw new MessageAuthorityError("block_undo_conflict", 409, "concurrent edit");
      },
    },
  );
  assert.equal(conflictRes.code, "block_undo_conflict");
  assert.match(conflictRes.text, /concurrently/u);

  // 5. Home container permission denied (403 forbidden).
  const forbiddenRes = await runCmd(
    { messageId: "cmd-forbid", actorUserId: "u-2", senderId: "u-2" },
    {
      undo: async () => {
        throw new MessageAuthorityError("forbidden", 403, "Principal lacks write permission on block home container");
      },
    },
  );
  assert.equal(forbiddenRes.code, "forbidden");
  assert.match(forbiddenRes.text, /home container/u);
  assert.equal(recorded.length, 5);
});
