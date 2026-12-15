import { isolatedPostgres, integration } from "./postgres-database.fixture.mjs";
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";

import { createAuthorityDatabase } from "../dist/client.js";
import { readChannelDocumentWindows } from "../dist/message-document-window.js";
import { PostgresMessageRepository } from "../dist/message-control.js";
import { defaultMessagePosition, MAX_MESSAGE_POSITION_LENGTH } from "@xmatrix/protocol";
import {
  appendTestBlock as appendBlock,
  seedTestMessageChannel,
  TEST_MESSAGE_HASH as HASH,
} from "./message-postgres-channel.fixture.mjs";

const seedChannel = (client, id) =>
  seedTestMessageChannel(client, { prefix: "pos", id, spaceName: "Positions", includeOtherChannel: true });

const openPositionTestDatabase = (url, applicationName) => createAuthorityDatabase({
  connectionString: url.toString(),
  shardId: "shard-0",
  applicationName,
  statementTimeoutMs: 10_000,
  transactionTimeoutMs: 15_000,
  lockTimeoutMs: 5_000,
});

integration("message block positions: NULL tail invariant, after/under 1-level hierarchy, document order, concurrency, and 512 saturation", async () => {
  const isolated = await isolatedPostgres("message_position");
  const { client, url } = isolated;
  const database = openPositionTestDatabase(url, "message-position-test");
  try {
    const repo = new PostgresMessageRepository(database);
    const ctx = await seedChannel(client, randomUUID().slice(0, 8));
    const principal = { kind: "user", id: ctx.user };

    // 1. Tail appends leave stored `position` NULL and expose effective defaultMessagePosition(seq).
    const m1 = await appendBlock(repo, { ...ctx, messageId: "m-1", body: "one" });
    const m2 = await appendBlock(repo, { ...ctx, messageId: "m-2", body: "two" });
    assert.equal(m1.position, defaultMessagePosition(1));
    assert.equal(m2.position, defaultMessagePosition(2));
    assert.equal(m1.parentMessageId, undefined);
    const rawTail = await client.query(
      "SELECT message_id, position, parent_message_id FROM data.messages WHERE space_id=$1 AND channel_id=$2 ORDER BY timeline_sequence",
      [ctx.space, ctx.channel],
    );
    assert.deepEqual(rawTail.rows, [
      { message_id: "m-1", position: null, parent_message_id: null },
      { message_id: "m-2", position: null, parent_message_id: null },
    ]);

    // 2. after:<last block> also leaves stored `position` NULL (tail append invariant).
    const m3 = await appendBlock(repo, { ...ctx, messageId: "m-3", body: "three", afterMessageId: "m-2" });
    assert.equal(m3.position, defaultMessagePosition(3));
    const rawM3 = await client.query(
      "SELECT position, parent_message_id FROM data.messages WHERE space_id=$1 AND message_id='m-3'",
      [ctx.space],
    );
    assert.deepEqual(rawM3.rows[0], { position: null, parent_message_id: null });

    // 3. after:m-1 inserts between m-1 and m-2 without changing default sequence order.
    const mMid = await appendBlock(repo, { ...ctx, messageId: "m-mid", body: "between 1 and 2", afterMessageId: "m-1" });
    assert.ok(mMid.position > defaultMessagePosition(1) && mMid.position < defaultMessagePosition(2));
    assert.equal(mMid.parentMessageId, undefined);

    const bySeq = await repo.history({
      requestId: "h-seq", spaceId: ctx.space, channelId: ctx.channel, principal, limit: 20,
    });
    assert.deepEqual(bySeq.messages.map((m) => m.messageId), ["m-1", "m-2", "m-3", "m-mid"]);

    const byPos = await repo.history({
      requestId: "h-pos", spaceId: ctx.space, channelId: ctx.channel, principal, limit: 20, order: "position",
    });
    assert.deepEqual(byPos.messages.map((m) => m.messageId), ["m-1", "m-mid", "m-2", "m-3"]);

    // 4. under:m-1 attaches children; under:<child> caps at one level (same parent m-1);
    //    after:m-1 lands after m-1's children; after:<child> inherits parent m-1.
    const c1 = await appendBlock(repo, { ...ctx, messageId: "c-1", body: "child 1", underMessageId: "m-1" });
    const c2 = await appendBlock(repo, { ...ctx, messageId: "c-2", body: "child 2", underMessageId: "m-1" });
    const c3 = await appendBlock(repo, { ...ctx, messageId: "c-3", body: "child via child", underMessageId: "c-1" });
    assert.equal(c1.parentMessageId, "m-1");
    assert.equal(c2.parentMessageId, "m-1");
    assert.equal(c3.parentMessageId, "m-1", "nesting is capped at one level");

    const c1b = await appendBlock(repo, { ...ctx, messageId: "c-1b", body: "after c1", afterMessageId: "c-1" });
    assert.equal(c1b.parentMessageId, "m-1", "after:<child> inherits parent");

    const sibAfterM1 = await appendBlock(repo, { ...ctx, messageId: "sib-1", body: "sibling after m1 subtree", afterMessageId: "m-1" });
    assert.equal(sibAfterM1.parentMessageId, undefined);

    const fullDoc = await repo.history({
      requestId: "h-doc", spaceId: ctx.space, channelId: ctx.channel, principal, limit: 20, order: "position",
    });
    assert.deepEqual(
      fullDoc.messages.map((m) => m.messageId),
      ["m-1", "c-1", "c-1b", "c-2", "c-3", "sib-1", "m-mid", "m-2", "m-3"],
    );

    const single = await repo.history({
      requestId: "h-single", spaceId: ctx.space, channelId: ctx.channel, principal, messageId: "c-1", limit: 1,
    });
    assert.deepEqual(single.messages.map(row => row.messageId), ["c-1"]);
    assert.equal(single.hasMore, false);

    // 5. Document-order pagination (`beforePosition`/`beforeMessageId` and `afterPosition`/`afterMessageId`).
    const tailPage = await repo.history({
      requestId: "h-p1", spaceId: ctx.space, channelId: ctx.channel, principal, limit: 4, order: "position",
    });
    assert.equal(tailPage.hasMore, true);
    assert.deepEqual(tailPage.messages.map((m) => m.messageId), ["sib-1", "m-mid", "m-2", "m-3"]);
    const prevPage = await repo.history({
      requestId: "h-p2", spaceId: ctx.space, channelId: ctx.channel, principal, limit: 4, order: "position",
      beforePosition: tailPage.messages[0].position, beforeMessageId: tailPage.messages[0].messageId,
    });
    assert.equal(prevPage.hasMore, true);
    assert.deepEqual(prevPage.messages.map((m) => m.messageId), ["c-1", "c-1b", "c-2", "c-3"]);
    const forwardPage = await repo.history({
      requestId: "h-p3", spaceId: ctx.space, channelId: ctx.channel, principal, limit: 3, order: "position",
      afterPosition: prevPage.messages[0].position, afterMessageId: prevPage.messages[0].messageId,
    });
    assert.deepEqual(forwardPage.messages.map((m) => m.messageId), ["c-1b", "c-2", "c-3"]);

    // 6. Concurrency: two concurrent `after:m-2` appends both commit and sort deterministically.
    const [concA, concB] = await Promise.all([
      appendBlock(repo, { ...ctx, messageId: "conc-a", body: "concurrent A", afterMessageId: "m-2" }),
      appendBlock(repo, { ...ctx, messageId: "conc-b", body: "concurrent B", afterMessageId: "m-2" }),
    ]);
    assert.ok(concA.position > defaultMessagePosition(2) && concA.position < defaultMessagePosition(3));
    assert.ok(concB.position > defaultMessagePosition(2) && concB.position < defaultMessagePosition(3));

    // 7. 512-byte ceiling saturation: writing after a maxed-out 512-char key still succeeds and shares `lo`.
    const maxKey = `${defaultMessagePosition(2)}${"z".repeat(MAX_MESSAGE_POSITION_LENGTH - 19)}`;
    await client.query(
      "UPDATE data.messages SET position = $3 WHERE space_id=$1 AND message_id=$2",
      [ctx.space, "conc-b", maxKey],
    );
    const sat = await appendBlock(repo, { ...ctx, messageId: "sat-1", body: "after saturated", afterMessageId: "conc-b" });
    assert.equal(sat.position, maxKey, "saturated insert falls back to lo without rejecting");

    // 7b. Soft-deleted target still resolves its position so concurrent deletes never reject inserts.
    await client.query(
      "UPDATE data.messages SET deleted_at = now() WHERE space_id=$1 AND message_id='m-mid'",
      [ctx.space],
    );
    const afterDeleted = await appendBlock(repo, { ...ctx, messageId: "after-del", body: "after deleted", afterMessageId: "m-mid" });
    assert.ok(afterDeleted.position > mMid.position && afterDeleted.position < defaultMessagePosition(2));

    // 8. Negative checks: missing/cross-channel target rejected with 400; both after+under rejected with 400.
    await assert.rejects(
      appendBlock(repo, { ...ctx, messageId: "bad-target", afterMessageId: "does-not-exist" }),
      (error) => error?.code === "invalid_position_target" && error?.status === 400,
    );
    await assert.rejects(
      appendBlock(repo, { ...ctx, messageId: "bad-both", afterMessageId: "m-1", underMessageId: "m-1" }),
      (error) => error?.code === "invalid_command" && error?.status === 400,
    );
  } finally {
    await isolated.close();
  }
});

integration("message block moves: subtree after:, under: guard, tail invariant, concurrent moves, provenance, one-step revert, and permissions", async () => {
  const isolated = await isolatedPostgres("message_move");
  const { client, url } = isolated;
  const database = openPositionTestDatabase(url, "message-move-test");
  try {
    const repo = new PostgresMessageRepository(database);
    const id = randomUUID().slice(0, 8);
    const ctx = await seedChannel(client, id);
    const peerUser = `peer-move-${id}`;
    await client.query(
      `INSERT INTO data.space_members (space_id,user_id,role,display_name,email,version,created_at,updated_at)
       VALUES ($1,$2,'member','Bob','bob@example.com',1,now(),now())`,
      [ctx.space, peerUser],
    );
    const owner = { kind: "user", id: ctx.user };
    const peer = { kind: "user", id: peerUser };
    const docOrder = async () => (await repo.history({
      requestId: `hist:${randomUUID()}`, spaceId: ctx.space, channelId: ctx.channel,
      principal: owner, order: "position", limit: 50,
    })).messages.map((m) => ({
      id: m.messageId, parent: m.parentMessageId ?? null, version: m.entityVersion, pos: m.position,
    }));

    // Seed blocks: b1 -> (b1c1, b1c2) -> b2 -> b3, plus a block in another channel.
    await appendBlock(repo, { ...ctx, messageId: "b-1", body: "section 1" });
    await appendBlock(repo, { ...ctx, messageId: "b-2", body: "section 2" });
    await appendBlock(repo, { ...ctx, messageId: "b-3", body: "section 3" });
    await appendBlock(repo, { ...ctx, messageId: "b-1-c1", body: "child 1", underMessageId: "b-1" });
    await appendBlock(repo, { ...ctx, messageId: "b-1-c2", body: "child 2", underMessageId: "b-1" });
    await appendBlock(repo, { ...ctx, channel: ctx.otherChannel, messageId: "other-1", body: "other channel" });

    assert.deepEqual((await docOrder()).map((m) => m.id), ["b-1", "b-1-c1", "b-1-c2", "b-2", "b-3"]);
    const beforeSnapshot = (await client.query(
      "SELECT body_hash, author_kind, author_id, sent_at, edited_at, payload_bundle_base64 FROM data.messages WHERE space_id=$1 AND message_id='b-1'",
      [ctx.space],
    )).rows[0];

    // 1. Peer (non-author participant) moves b-1 (which has children) via `after:b-2`:
    //    entire subtree [b-1, b-1-c1, b-1-c2] moves together between b-2 and b-3,
    //    content/author/sentAt stay untouched, entityVersion increments, 1 provenance row records children.
    const moveSubtree = await repo.moveMessage({
      requestId: "move-1", commandId: "cmd:move-1", requestDigest: HASH,
      spaceId: ctx.space, channelId: ctx.channel, messageId: "b-1",
      principal: peer, actorSnapshot: { kind: "user", userId: peerUser, label: "Bob" },
      afterMessageId: "b-2",
    });
    assert.equal(moveSubtree.entityVersion, 2);
    assert.equal(moveSubtree.move.movedChildren.length, 2);
    assert.equal(moveSubtree.move.actorId, peerUser);
    assert.deepEqual((await docOrder()).map((m) => m.id), ["b-2", "b-1", "b-1-c1", "b-1-c2", "b-3"]);
    // A waking edit may arrive after a move on a different machine. Its context
    // must match the visible group and both adjacent roots from a single read.
    const windowsFor = principal => readChannelDocumentWindows(database, {
      requestId: "window-after-move", spaceId: ctx.space, channelId: ctx.channel, principal,
      messageIds: ["b-1", "b-1-c2", "missing"], resolvedPlacement: { shardId: "shard-0", placementEpoch: 1 },
    });
    const windows = await windowsFor(peer);
    for (const id of ["b-1", "b-1-c2"]) {
      assert.deepEqual(windows.get(id).map(row => row.messageId), ["b-2", "b-1", "b-1-c1", "b-1-c2", "b-3"]);
      assert.equal(windows.get(id)[2].parentMessageId, "b-1");
    }
    assert.equal(windows.has("missing"), false);
    await assert.rejects(windowsFor({ kind: "user", id: "outside" }), error => error.status === 403);
    const afterSnapshot = (await client.query(
      "SELECT body_hash, author_kind, author_id, sent_at, edited_at, payload_bundle_base64 FROM data.messages WHERE space_id=$1 AND message_id='b-1'",
      [ctx.space],
    )).rows[0];
    assert.deepEqual(afterSnapshot, beforeSnapshot, "move must never modify body, author, sentAt, or payload");
    // Move must increment entity_version without bumping invocation_input_version (on parent or children).
    const versionsAfterMove = (await client.query(
      "SELECT message_id, entity_version::int, invocation_input_version::int FROM data.messages WHERE space_id=$1 AND message_id IN ('b-1','b-1-c1','b-1-c2') ORDER BY message_id",
      [ctx.space],
    )).rows;
    assert.deepEqual(versionsAfterMove, [
      { message_id: "b-1", entity_version: 2, invocation_input_version: 1 },
      { message_id: "b-1-c1", entity_version: 2, invocation_input_version: 1 },
      { message_id: "b-1-c2", entity_version: 2, invocation_input_version: 1 },
    ]);

    // 2. One-step revert restores parent AND both children back to original order; second revert returns 409.
    const reverted = await repo.revertMessageMove({
      requestId: "rev-1", commandId: "cmd:rev-1", requestDigest: HASH,
      spaceId: ctx.space, channelId: ctx.channel, messageId: "b-1", principal: owner,
    });
    assert.equal(reverted.entityVersion, 3);
    assert.equal(reverted.move.targetKind, "revert");
    assert.equal(reverted.move.revertedMoveId, moveSubtree.move.moveId);
    assert.deepEqual((await docOrder()).map((m) => m.id), ["b-1", "b-1-c1", "b-1-c2", "b-2", "b-3"]);
    await assert.rejects(
      repo.revertMessageMove({
        requestId: "rev-2", commandId: "cmd:rev-2", requestDigest: HASH,
        spaceId: ctx.space, channelId: ctx.channel, messageId: "b-1", principal: owner,
      }),
      (error) => error?.code === "move_already_reverted" && error?.status === 409,
    );

    // 3. `under:` on a block that has children returns 400 cannot_nest_parent_block with actionable hint.
    await assert.rejects(
      repo.moveMessage({
        requestId: "move-nest", commandId: "cmd:move-nest", requestDigest: HASH,
        spaceId: ctx.space, channelId: ctx.channel, messageId: "b-1",
        principal: owner, underMessageId: "b-2",
      }),
      (error) => error?.code === "cannot_nest_parent_block" && error?.status === 400 && /after:/u.test(error.message),
    );

    // 4. Tail move invariant: moving b-2 after the tail block b-3 allocates a key strictly between b-3
    //    and defaultMessagePosition(max_seq + 1), so a later tail append b-4 still sorts after b-2.
    await repo.moveMessage({
      requestId: "move-tail", commandId: "cmd:move-tail", requestDigest: HASH,
      spaceId: ctx.space, channelId: ctx.channel, messageId: "b-2",
      principal: owner, afterMessageId: "b-3",
    });
    await appendBlock(repo, { ...ctx, messageId: "b-4", body: "new tail" });
    assert.deepEqual((await docOrder()).map((m) => m.id), ["b-1", "b-1-c1", "b-1-c2", "b-3", "b-2", "b-4"]);

    // 5. Concurrent moves of the same block: both commit without 409, both leave provenance, last commit wins.
    const [cm1, cm2] = await Promise.all([
      repo.moveMessage({
        requestId: "conc-m1", commandId: "cmd:conc-m1", requestDigest: HASH,
        spaceId: ctx.space, channelId: ctx.channel, messageId: "b-3",
        principal: owner, underMessageId: "b-1",
      }),
      repo.moveMessage({
        requestId: "conc-m2", commandId: "cmd:conc-m2", requestDigest: HASH,
        spaceId: ctx.space, channelId: ctx.channel, messageId: "b-3",
        principal: peer, afterMessageId: "b-4",
      }),
    ]);
    assert.ok(cm1.entityVersion >= 2 && cm2.entityVersion >= 2 && cm1.entityVersion !== cm2.entityVersion);
    const moves = await repo.listMessageMoves({
      requestId: "list-moves", spaceId: ctx.space, channelId: ctx.channel,
      messageId: "b-3", principal: owner,
    });
    assert.equal(moves.length, 2, "both concurrent moves must record provenance");

    // 6. Cross-channel target rejected with 400; non-member rejected with 404.
    await assert.rejects(
      repo.moveMessage({
        requestId: "cross-ch", commandId: "cmd:cross-ch", requestDigest: HASH,
        spaceId: ctx.space, channelId: ctx.channel, messageId: "b-2",
        principal: owner, afterMessageId: "other-1",
      }),
      (error) => error?.code === "invalid_position_target" && error?.status === 400,
    );
    await assert.rejects(
      repo.moveMessage({
        requestId: "outsider", commandId: "cmd:outsider", requestDigest: HASH,
        spaceId: ctx.space, channelId: ctx.channel, messageId: "b-2",
        principal: { kind: "user", id: "stranger-user" }, afterMessageId: "b-1",
      }),
      (error) => error?.status === 404,
    );

    // 7. Revert cannot recreate two-level nesting when a former child acquired children while top-level.
    await appendBlock(repo, { ...ctx, messageId: "p-root", body: "parent P" });
    await appendBlock(repo, { ...ctx, messageId: "x-child", body: "child X", underMessageId: "p-root" });
    await repo.moveMessage({
      requestId: "x-to-top", commandId: "cmd:x-to-top", requestDigest: HASH,
      spaceId: ctx.space, channelId: ctx.channel, messageId: "x-child",
      principal: owner, afterMessageId: "p-root",
    });
    await appendBlock(repo, { ...ctx, messageId: "x-grandchild", body: "child of X", underMessageId: "x-child" });
    await assert.rejects(
      repo.revertMessageMove({
        requestId: "x-revert-nest", commandId: "cmd:x-revert-nest", requestDigest: HASH,
        spaceId: ctx.space, channelId: ctx.channel, messageId: "x-child", principal: owner,
      }),
      (error) => error?.code === "cannot_nest_parent_block" && error?.status === 409 && /after:/u.test(error.message),
    );

    // 8. Concurrent `append under:X` and `move X under:P` serialize via shared channel move lock,
    //    never producing two-level nesting (a child whose parent itself has a parent).
    for (let round = 0; round < 5; round += 1) {
      const pId = `race-p-${round}`;
      const xId = `race-x-${round}`;
      const aId = `race-a-${round}`;
      await appendBlock(repo, { ...ctx, messageId: pId, body: `P ${round}` });
      await appendBlock(repo, { ...ctx, messageId: xId, body: `X ${round}` });
      await Promise.allSettled([
        appendBlock(repo, { ...ctx, messageId: aId, body: `under X ${round}`, underMessageId: xId }),
        repo.moveMessage({
          requestId: `race-move-${round}`, commandId: `cmd:race-move-${round}`, requestDigest: HASH,
          spaceId: ctx.space, channelId: ctx.channel, messageId: xId,
          principal: peer, underMessageId: pId,
        }),
      ]);
    }
    const twoLevel = (await client.query(
      `SELECT COUNT(*)::int AS count FROM data.messages child
       JOIN data.messages parent
         ON parent.space_id = child.space_id AND parent.channel_id = child.channel_id
        AND parent.message_id = child.parent_message_id
       WHERE child.space_id = $1 AND child.channel_id = $2
         AND child.deleted_at IS NULL AND parent.parent_message_id IS NOT NULL`,
      [ctx.space, ctx.channel],
    )).rows[0];
    assert.equal(twoLevel.count, 0, "no block may ever have a parent that itself has a parent");

    // 9. Reverting a parent move skips any child that was independently moved after the parent move,
    //    while still restoring untouched children and preserving invocation_input_version.
    await appendBlock(repo, { ...ctx, messageId: "sub-p", body: "parent" });
    await appendBlock(repo, { ...ctx, messageId: "sub-c1", body: "child 1", underMessageId: "sub-p" });
    await appendBlock(repo, { ...ctx, messageId: "sub-c2", body: "child 2", underMessageId: "sub-p" });
    await appendBlock(repo, { ...ctx, messageId: "sub-anchor", body: "anchor" });
    await repo.moveMessage({
      requestId: "sub-move", commandId: "cmd:sub-move", requestDigest: HASH,
      spaceId: ctx.space, channelId: ctx.channel, messageId: "sub-p",
      principal: owner, afterMessageId: "sub-anchor",
    });
    const indMove = await repo.moveMessage({
      requestId: "sub-c1-ind", commandId: "cmd:sub-c1-ind", requestDigest: HASH,
      spaceId: ctx.space, channelId: ctx.channel, messageId: "sub-c1",
      principal: peer, afterMessageId: "sub-c2",
    });
    const revSub = await repo.revertMessageMove({
      requestId: "sub-rev", commandId: "cmd:sub-rev", requestDigest: HASH,
      spaceId: ctx.space, channelId: ctx.channel, messageId: "sub-p", principal: owner,
    });
    assert.deepEqual(revSub.move.movedChildren.map((c) => c.messageId), ["sub-c2"],
      "revert should restore untouched sub-c2 and skip independently moved sub-c1");
    const c1Row = (await client.query(
      "SELECT position, invocation_input_version::int FROM data.messages WHERE space_id=$1 AND message_id='sub-c1'",
      [ctx.space],
    )).rows[0];
    assert.equal(c1Row.position, indMove.position, "independently moved child keeps its newer position");
    assert.equal(c1Row.invocation_input_version, 1, "invocation_input_version stays 1 across moves and reverts");

    // 10. Revert rejects with 409 move_revert_target_moved (hinting under:<parent>) when the original
    //     parent moved afterward (either as a top-level block or under another parent), leaving the block untouched.
    await appendBlock(repo, { ...ctx, messageId: "rm-p", body: "orig parent P" });
    await appendBlock(repo, { ...ctx, messageId: "rm-x", body: "orig child X", underMessageId: "rm-p" });
    await appendBlock(repo, { ...ctx, messageId: "rm-q", body: "other top block Q" });
    const xMovedAway = await repo.moveMessage({
      requestId: "rm-x-away", commandId: "cmd:rm-x-away", requestDigest: HASH,
      spaceId: ctx.space, channelId: ctx.channel, messageId: "rm-x",
      principal: owner, afterMessageId: "rm-q",
    });
    await repo.moveMessage({
      requestId: "rm-p-top-move", commandId: "cmd:rm-p-top-move", requestDigest: HASH,
      spaceId: ctx.space, channelId: ctx.channel, messageId: "rm-p",
      principal: peer, afterMessageId: "rm-x",
    });
    await assert.rejects(
      repo.revertMessageMove({
        requestId: "rm-x-rev-1", commandId: "cmd:rm-x-rev-1", requestDigest: HASH,
        spaceId: ctx.space, channelId: ctx.channel, messageId: "rm-x", principal: owner,
      }),
      (error) => error?.code === "move_revert_target_moved" && error?.status === 409
        && error.message.includes("under:rm-p"),
    );
    const xRowAfterReject = (await client.query(
      "SELECT position, parent_message_id FROM data.messages WHERE space_id=$1 AND message_id='rm-x'",
      [ctx.space],
    )).rows[0];
    assert.equal(xRowAfterReject.position, xMovedAway.position, "rejected revert must leave X position unchanged");
    assert.equal(xRowAfterReject.parent_message_id, null, "rejected revert must leave X parent unchanged");

    await appendBlock(repo, { ...ctx, messageId: "rm-p2", body: "orig parent P2" });
    await appendBlock(repo, { ...ctx, messageId: "rm-y", body: "orig child Y", underMessageId: "rm-p2" });
    const yMovedAway = await repo.moveMessage({
      requestId: "rm-y-away", commandId: "cmd:rm-y-away", requestDigest: HASH,
      spaceId: ctx.space, channelId: ctx.channel, messageId: "rm-y",
      principal: owner, afterMessageId: "rm-q",
    });
    await repo.moveMessage({
      requestId: "rm-p2-under-q", commandId: "cmd:rm-p2-under-q", requestDigest: HASH,
      spaceId: ctx.space, channelId: ctx.channel, messageId: "rm-p2",
      principal: peer, underMessageId: "rm-q",
    });
    await assert.rejects(
      repo.revertMessageMove({
        requestId: "rm-y-rev-1", commandId: "cmd:rm-y-rev-1", requestDigest: HASH,
        spaceId: ctx.space, channelId: ctx.channel, messageId: "rm-y", principal: owner,
      }),
      (error) => error?.code === "move_revert_target_moved" && error?.status === 409
        && error.message.includes("under:rm-p2"),
    );
    const yRowAfterReject = (await client.query(
      "SELECT position, parent_message_id FROM data.messages WHERE space_id=$1 AND message_id='rm-y'",
      [ctx.space],
    )).rows[0];
    assert.equal(yRowAfterReject.position, yMovedAway.position, "rejected revert must leave Y position unchanged");
    assert.equal(yRowAfterReject.parent_message_id, null, "rejected revert must leave Y parent unchanged");
  } finally {
    await isolated.close();
  }
});

integration("position history pagination: distinct prepared statements per cursor shape and direct B-tree Index Cond under generic plans", async () => {
  const isolated = await isolatedPostgres("message_pos_plan");
  const { client, url } = isolated;
  const database = openPositionTestDatabase(url, "message-position-plan-test");
  try {
    const id = randomUUID().slice(0, 8);
    const ctx = await seedChannel(client, id);
    const principal = { kind: "user", id: ctx.user };
    // Seed enough rows across the channel so PostgreSQL chooses an index seek
    // over a sequential scan on a freshly analyzed table.
    const total = 180;
    const now = new Date().toISOString();
    await client.query(
      `INSERT INTO data.messages (
        space_id, channel_id, message_id, timeline_sequence, position, entity_version, author_kind, author_id,
        message_kind, content_hash, payload_kind, payload_ref, reactions_json, annotations_json,
        attachments_json, sent_at, updated_at, created_at, search_rank_sequence
      )
      SELECT $1, $2, 'bulk-' || lpad(g::text, 4, '0'), g, lpad(g::text, 19, '0'), 1, 'user', $3,
        'xmatrix.message.text', $4, 'inline', 'inline', '[]'::jsonb, '[]'::jsonb, '[]'::jsonb,
        $5::timestamptz, $5::timestamptz, $5::timestamptz, g
      FROM generate_series(1, $6) AS g`,
      [ctx.space, ctx.channel, ctx.user, HASH, now, total],
    );
    await client.query("ANALYZE data.messages");

    // 1. Alternating ASC / DESC and cursor shapes on a single session must never
    // collide on prepared statement names or return wrong ordering.
    const session = database.openSession();
    try {
      const sessionRepo = new PostgresMessageRepository(session, true);
      const tail = await sessionRepo.history({
        requestId: "plan-tail", spaceId: ctx.space, channelId: ctx.channel, principal, limit: 10, order: "position",
      });
      assert.equal(tail.messages[0].messageId, "bulk-0171");
      assert.equal(tail.messages.at(-1).messageId, "bulk-0180");

      const beforePair = await sessionRepo.history({
        requestId: "plan-before-pair", spaceId: ctx.space, channelId: ctx.channel, principal, limit: 10, order: "position",
        beforePosition: tail.messages[0].position, beforeMessageId: tail.messages[0].messageId,
      });
      assert.equal(beforePair.messages[0].messageId, "bulk-0161");
      assert.equal(beforePair.messages.at(-1).messageId, "bulk-0170");

      const afterPair = await sessionRepo.history({
        requestId: "plan-after-pair", spaceId: ctx.space, channelId: ctx.channel, principal, limit: 5, order: "position",
        afterPosition: beforePair.messages[0].position, afterMessageId: beforePair.messages[0].messageId,
      });
      assert.deepEqual(
        afterPair.messages.map((m) => m.messageId),
        ["bulk-0162", "bulk-0163", "bulk-0164", "bulk-0165", "bulk-0166"],
      );

      const beforePosOnly = await sessionRepo.history({
        requestId: "plan-before-pos", spaceId: ctx.space, channelId: ctx.channel, principal, limit: 5, order: "position",
        beforePosition: beforePair.messages[0].position,
      });
      assert.equal(beforePosOnly.messages.at(-1).messageId, "bulk-0160");

      const seqBefore = await sessionRepo.history({
        requestId: "plan-seq-before", spaceId: ctx.space, channelId: ctx.channel, principal, limit: 5,
        order: "sequence", beforeSequence: 50,
      });
      assert.equal(seqBefore.messages.at(-1).messageId, "bulk-0049");

      const seqAfter = await sessionRepo.history({
        requestId: "plan-seq-after", spaceId: ctx.space, channelId: ctx.channel, principal, limit: 5,
        order: "sequence", afterSequence: 50,
      });
      assert.equal(seqAfter.messages[0].messageId, "bulk-0051");
    } finally {
      await session.close();
    }

    // 2. Verify under forced generic plan that `before_pair` binds the cursor
    // directly into `messages_channel_position_idx` Index Cond (no generic-plan
    // full-channel filter scan).
    await client.query("SET plan_cache_mode = force_generic_plan");
    try {
      await client.query(
        `PREPARE pos_before_pair_plan (text, text, text, text, integer) AS
         SELECT message_id
         FROM data.messages
         WHERE space_id = $1 AND channel_id = $2 AND deleted_at IS NULL
           AND ((COALESCE(position, lpad(timeline_sequence::text, 19, '0')) COLLATE "C"), message_id COLLATE "C")
             < ($3::text COLLATE "C", $4::text COLLATE "C")
         ORDER BY (COALESCE(position, lpad(timeline_sequence::text, 19, '0')) COLLATE "C") DESC,
           (message_id COLLATE "C") DESC
         LIMIT $5`,
      );
      const explain = await client.query(
        `EXPLAIN (FORMAT JSON) EXECUTE pos_before_pair_plan('${ctx.space}', '${ctx.channel}', '${defaultMessagePosition(50)}', 'bulk-0050', 10)`,
      );
      const planJson = JSON.stringify(explain.rows[0]["QUERY PLAN"]);
      assert.match(planJson, /messages_channel_position_idx/, "must use messages_channel_position_idx");
      assert.match(planJson, /Index Cond/, "must push cursor into B-tree Index Cond even under generic plan");
      assert.doesNotMatch(planJson, /"Filter":/, "must not fall back to post-scan Filter on cursor");
    } finally {
      await client.query("DEALLOCATE ALL");
      await client.query("RESET plan_cache_mode");
    }
  } finally {
    await isolated.close();
  }
});
