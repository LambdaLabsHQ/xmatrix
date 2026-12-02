import assert from "node:assert/strict";
import test from "node:test";
import { MessageAuthorityError } from "@xmatrix/db";
import { isBlockRevisionsEnabled, mayBlockRevisionsBeEnabled } from "../src/block-revision-flag";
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

const historyResult = (currentVersion, recalledAt, revisions) => ({
  blockId: "blk-1",
  channelId: "ch-1",
  homeContainerId: "ch-1",
  currentVersion,
  recalledAt,
  revisions,
});

const revRow = (revision, kind, body, basedOnRevision = null) => ({
  spaceId: "sp-1",
  blockId: "blk-1",
  revision,
  kind,
  contentHash: `h${revision}`,
  body,
  basedOnRevision,
  authors: [{ kind: "user", id: "u-1" }],
  createdAt: `2026-12-02T09:0${revision}:00.000Z`,
  updatedAt: `2026-12-02T09:0${revision}:00.000Z`,
});

test("block revision flag defaults OFF even on -beta.N without allowlist, supports Space allowlist, and honors explicit kill-switch", () => {
  // Beta build without allowlist MUST NOT write (Hub serves both beta and prod).
  assert.equal(releaseChannelForVersion("4.16.1-beta.90"), "beta");
  assert.equal(isBlockRevisionsEnabled({ XMATRIX_RELEASE_CHANNEL: "beta" }, "space-any"), false);
  assert.equal(mayBlockRevisionsBeEnabled({ XMATRIX_RELEASE_CHANNEL: "beta" }), false);
  assert.equal(isBlockRevisionsEnabled({ XMATRIX_RELEASE_CHANNEL: "stable" }, "space-any"), false);
  assert.equal(isBlockRevisionsEnabled({}, "space-any"), false);

  // Per-Space allowlist enables only listed Spaces when global flag is unset.
  const allowlisted = {
    XMATRIX_RELEASE_CHANNEL: "beta",
    BLOCK_REVISIONS_SPACE_IDS: "space-beta-1, space-beta-2",
  };
  assert.equal(mayBlockRevisionsBeEnabled(allowlisted), true);
  assert.equal(isBlockRevisionsEnabled(allowlisted, "space-beta-1"), true);
  assert.equal(isBlockRevisionsEnabled(allowlisted, "space-beta-2"), true);
  assert.equal(isBlockRevisionsEnabled(allowlisted, "space-other"), false);
  assert.equal(isBlockRevisionsEnabled(allowlisted), false);

  // Explicit BLOCK_REVISIONS_ENABLED="false" has highest priority over allowlist.
  const killed = { ...allowlisted, BLOCK_REVISIONS_ENABLED: "false" };
  assert.equal(mayBlockRevisionsBeEnabled(killed), false);
  assert.equal(isBlockRevisionsEnabled(killed, "space-beta-1"), false);

  // Explicit BLOCK_REVISIONS_ENABLED="true" enables every Space.
  assert.equal(
    isBlockRevisionsEnabled({ XMATRIX_RELEASE_CHANNEL: "stable", BLOCK_REVISIONS_ENABLED: "true" }, "space-any"),
    true,
  );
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

test("dispatchProductBlockRevisionCommand enforces flags, redacts recalled history, and formats receipts", async () => {
  const recorded = [];
  const recordResult = async (_env, payload) => {
    recorded.push(payload);
  };
  const runCmd = (overrides, deps = {}) =>
    dispatchProductBlockRevisionCommand(
      {
        env: { BLOCK_REVISIONS_SPACE_IDS: "sp-1" },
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

  // 1. Beta without allowlist short-circuits cleanly without touching DB history/undo.
  let touched = false;
  const disabled = await runCmd(
    {
      env: { XMATRIX_RELEASE_CHANNEL: "beta" },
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

  // 2. Ordinary edits between non-recalled revisions show body snippets.
  const historyRes = await runCmd(
    { messageId: "cmd-hist", command: { kind: "history", blockId: "blk-1", limit: 5 } },
    { history: async () => historyResult(2, null, [revRow(2, "edit", "edited text", 1), revRow(1, "create", "initial text")]) },
  );
  assert.equal(historyRes.code, "block_history");
  assert.match(historyRes.text, /v2 \[edit <- v1\].*edited text/u);
  assert.match(historyRes.text, /v1 \[create\].*initial text/u);

  // 3. Recalled block history MUST NOT leak pre-recall body text in Channel receipt.
  const recalledRes = await runCmd(
    { messageId: "cmd-recalled-hist", command: { kind: "history", blockId: "blk-1" } },
    {
      history: async () => historyResult(3, "2026-12-02T09:03:00.000Z", [
        revRow(3, "recall", null, 2),
        revRow(2, "edit", "SECRET_EDITED_TEXT", 1),
        revRow(1, "create", "SECRET_ORIGINAL_TEXT"),
      ]),
    },
  );
  assert.equal(recalledRes.code, "block_history");
  assert.match(recalledRes.text, /v3 \[recall <- v2\]/u);
  assert.match(recalledRes.text, /v1 \[create\]/u);
  assert.equal(recalledRes.text.includes("SECRET_ORIGINAL_TEXT"), false);
  assert.equal(recalledRes.text.includes("SECRET_EDITED_TEXT"), false);
  assert.equal(recalledRes.text.includes("(redacted)"), false);

  // 4. Even after a restore, recall/delete/purge and all earlier revisions omit body text,
  // while later ordinary edits still show snippets.
  const postRestoreRes = await runCmd(
    { messageId: "cmd-restore-hist", command: { kind: "history", blockId: "blk-1" } },
    {
      history: async () => historyResult(4, null, [
        revRow(4, "edit", "PUBLIC_AFTER_RESTORE", 3),
        revRow(3, "restore", "RESTORED_TEXT", 1),
        revRow(2, "recall", null, 1),
        revRow(1, "create", "PRE_RECALL_SECRET"),
      ]),
    },
  );
  assert.equal(postRestoreRes.text.includes("PRE_RECALL_SECRET"), false);
  assert.match(postRestoreRes.text, /v4 \[edit <- v3\].*PUBLIC_AFTER_RESTORE/u);

  // 5. Undo success passes expectedEntityVersion and returns restore receipt.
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

  // 6. Concurrent conflict (409), home container forbidden (403), and non-allowlisted Space (403).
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

  const spaceDisabledRes = await runCmd(
    { messageId: "cmd-space-off", command: { kind: "history", blockId: "blk-1" } },
    {
      history: async () => {
        throw new MessageAuthorityError("block_revisions_disabled", 403, "disabled for this Space");
      },
    },
  );
  assert.equal(spaceDisabledRes.code, "block_revisions_disabled");
  assert.equal(recorded.length, 8);
});
