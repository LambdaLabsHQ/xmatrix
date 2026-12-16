import assert from "node:assert/strict";

import {
  PostgresMessageRepository,
  readChannelEditedMessagesSince,
  readRunLaunchContextWatermark,
  recordRunLaunchContextWatermark,
} from "../dist/index.js";
import {
  TEST_MESSAGE_HASH,
  appendTestBlock,
  preparedTestMessage,
  seedTestMessageChannel,
} from "./message-postgres-channel.fixture.mjs";
import { connectedAuthority, integration } from "./postgres-database.fixture.mjs";

// Pre-upgrade rows could be promoted by an outbox entry after their commit.
async function seedLegacyPromotion(client, { spaceId, messageId, entityVersion }) {
  await client.query(`UPDATE data.message_mutations SET mutation_json = mutation_json ||
    '{"notifyAgents":false,"wakeMentionScope":""}'::jsonb
    WHERE space_id=$1 AND message_id=$2 AND entity_version=$3`, [spaceId, messageId, entityVersion]);
  await client.query(`INSERT INTO data.outbox
    (outbox_id, space_id, topic, aggregate_kind, aggregate_id, aggregate_sequence,
     payload_json, status, attempts, available_at, created_at, updated_at)
    VALUES ('edit-notify:' || encode(sha256(convert_to($1 || chr(31) || $2 || chr(31) || $3::bigint::text, 'UTF8')), 'hex'),
            $1, 'message.edit_notify_promote', 'message', $2, $3, '{}', 'delivered', 0, now(), now(), now())`,
    [spaceId, messageId, entityVersion]);
}

integration("readChannelEditedMessagesSince tracks committed wake scope and enforces maxSequence and authorization", async () => {
  const id = crypto.randomUUID().slice(0, 8);
  const { client: admin, session: database, close } = await connectedAuthority();
  const repo = new PostgresMessageRepository(database);
  let space;
  try {
    const seeded = await seedTestMessageChannel(admin, {
      prefix: "edit-since",
      id,
      spaceName: "EditedSince",
    });
    space = seeded.space;
    const closedCh = `closed-edit-${id}`;
    const memberId = `member-edit-${id}`;
    await admin.query(
      `INSERT INTO data.space_members (space_id,user_id,role,display_name,email,version,created_at,updated_at)
       VALUES ($1,$2,'member','Reader','reader@example.com',1,now(),now())`,
      [space, memberId],
    );
    await admin.query(
      `INSERT INTO data.channels (channel_id,space_id,name,name_key,mode,search_rank_sequence,version,metadata_json,created_at,updated_at)
       VALUES ($1,$2,$1,$1,'closed',$1,1,'{}',now(),now())`,
      [closedCh, space],
    );

    const editBlock = (messageId, expectedEntityVersion, body, editedAt, wake, wakeMentionScope = "") =>
      repo.updatePrepared({
        requestId: `edit:${messageId}:v${expectedEntityVersion + 1}`,
        commandId: `cmd:edit:${messageId}:v${expectedEntityVersion + 1}`,
        spaceId: space,
        channelId: seeded.channel,
        messageId,
        expectedEntityVersion,
        principal: { kind: "user", id: seeded.user },
        requestDigest: TEST_MESSAGE_HASH,
        prepared: preparedTestMessage(body),
        editedAt,
        nextBody: body,
        wakeMentionScope: wake ? wakeMentionScope : null,
      });

    // #1: waking edit after launch snapshot (with delta wakeMentionScope).
    await appendTestBlock(repo, { ...seeded, messageId: "m1-waking", body: "@antigravity:1 OpenNext" });
    await editBlock("m1-waking", 1, "@antigravity:1 OpenNext @codex:2 review", "2026-12-14T15:00:36.112Z", true, "@codex:2");

    // #2: silent keepup edit only -> notifyAgentsMaxVersion must be null.
    await appendTestBlock(repo, { ...seeded, messageId: "m2-silent", body: "draft" });
    await editBlock("m2-silent", 1, "draft still typing", "2026-12-14T15:00:36.500Z", false);

    // #3: waking edit at v2, then silent edit at v3 -> notifyAgentsMaxVersion stays 2.
    await appendTestBlock(repo, { ...seeded, messageId: "m3-mixed", body: "v1" });
    await editBlock("m3-mixed", 1, "v2 waking", "2026-12-14T15:00:35.500Z", true);
    await editBlock("m3-mixed", 2, "v3 silent", "2026-12-14T15:00:37.000Z", false);

    // #4–5: legacy true/false takes precedence over the recorded scope.
    for (const [messageId, wake, ms] of [["m4-promoted", true, 200], ["m5-suppressed", false, 400]]) {
      await appendTestBlock(repo, { ...seeded, messageId, body: "typo" });
      await editBlock(messageId, 1, "typo fixed?", `2026-12-14T15:00:37.${ms}Z`, !wake);
      await admin.query(`UPDATE data.message_mutations SET mutation_json = mutation_json ||
        jsonb_build_object('notifyAgents', $3::boolean)
        WHERE space_id=$1 AND message_id=$2 AND entity_version=2`, [space, messageId, wake]);
    }

    // #6: edited BEFORE cutoff -> excluded.
    await appendTestBlock(repo, { ...seeded, messageId: "m6-old", body: "old" });
    await editBlock("m6-old", 1, "old revised", "2026-12-14T14:55:00.000Z", true);

    // #7: sequence > maxSequence (6) -> excluded (handled by afterSequence replay).
    await appendTestBlock(repo, { ...seeded, messageId: "m7-newer-seq", body: "new" });
    await editBlock("m7-newer-seq", 1, "new revised", "2026-12-14T15:00:38.000Z", true);

    const result = await readChannelEditedMessagesSince(database, {
      requestId: `edited-since-${id}`,
      spaceId: space,
      channelId: seeded.channel,
      principal: { kind: "user", id: memberId },
      editedAfter: "2026-12-14T15:00:35.000Z",
      maxSequence: 6,
    });

    assert.deepEqual(
      result.entries.map((entry) => [
        entry.message.messageId,
        entry.message.entityVersion,
        entry.notifyAgentsMaxVersion,
        entry.notifyMentionScope,
      ]),
      [
        ["m1-waking", 2, 2, "@codex:2"],
        ["m2-silent", 2, null, null],
        ["m3-mixed", 3, 2, ""],
        ["m4-promoted", 2, 2, null],
        ["m5-suppressed", 2, null, null],
      ],
    );

    // 21 already-seen snapshot blocks must be filtered BEFORE LIMIT 20 so the 22nd new edit is not crowded out.
    const seenVersions = {};
    for (let index = 1; index <= 21; index += 1) {
      const msgId = `m-seen-${index}`;
      await appendTestBlock(repo, { ...seeded, messageId: msgId, body: `seen ${index}` });
      await editBlock(msgId, 1, `seen ${index} v2`, `2026-12-14T15:01:${String(index).padStart(2, "0")}.000Z`, true);
      seenVersions[msgId] = 2;
    }
    await appendTestBlock(repo, { ...seeded, messageId: "m-22nd-new", body: "draft 22" });
    await editBlock("m-22nd-new", 1, "OpenNext complete 22", "2026-12-14T15:01:30.000Z", true);

    const filtered = await readChannelEditedMessagesSince(database, {
      requestId: `edited-since-filtered-${id}`,
      spaceId: space,
      channelId: seeded.channel,
      principal: { kind: "user", id: memberId },
      editedAfter: "2026-12-14T15:01:00.000Z",
      maxSequence: 100,
      limit: 20,
      snapshotFromSequence: 8,
      editedVersions: seenVersions,
    });
    assert.deepEqual(
      filtered.entries.map((entry) => [entry.message.messageId, entry.message.entityVersion, entry.notifyAgentsMaxVersion]),
      [["m-22nd-new", 2, 2]],
    );
    assert.equal(filtered.hasMore, false);

    // 1 waking edit + 20 subsequent silent edits -> keyset pagination drains all 21 without dropping the waking edit.
    await appendTestBlock(repo, { ...seeded, messageId: "m-page-wake", body: "draft wake" });
    await editBlock("m-page-wake", 1, "complete question wake", "2026-12-14T15:02:01.000Z", true, "");
    for (let index = 1; index <= 20; index += 1) {
      const silentId = `m-page-silent-${index}`;
      await appendTestBlock(repo, { ...seeded, messageId: silentId, body: `s ${index}` });
      await editBlock(silentId, 1, `s ${index} v2`, `2026-12-14T15:02:${String(index + 1).padStart(2, "0")}.000Z`, false);
    }
    const readPage = (tag, cursor) => readChannelEditedMessagesSince(database, {
      requestId: `edited-since-${tag}-${id}`,
      spaceId: space,
      channelId: seeded.channel,
      principal: { kind: "user", id: memberId },
      editedAfter: "2026-12-14T15:02:00.000Z",
      maxSequence: 200,
      limit: 20,
      ...(cursor ? { afterEditedAt: cursor.editedAt, afterSequence: cursor.sequence } : {}),
    });
    const page1 = await readPage("p1");
    assert.equal(page1.entries.length, 20);
    assert.equal(page1.hasMore, true);
    assert.ok(page1.nextCursor);
    assert.equal(page1.entries[0].message.messageId, "m-page-wake");
    assert.equal(page1.entries[0].notifyMentionScope, "");
    const page2 = await readPage("p2", page1.nextCursor);
    assert.equal(page2.entries.length, 1);
    assert.equal(page2.hasMore, false);
    assert.equal(page2.entries[0].message.messageId, "m-page-silent-20");

    // Lock-free outbox fallback recovers Jev promotion even when mutation_json still has notifyAgents=false.
    await appendTestBlock(repo, { ...seeded, messageId: "m-outbox-promote", body: "draft outbox" });
    await editBlock("m-outbox-promote", 1, "typo fixed?", "2026-12-14T15:03:05.000Z", false, "");
    await seedLegacyPromotion(admin, {
      requestId: `fallback-${id}`,
      spaceId: space,
      channelId: seeded.channel,
      messageId: "m-outbox-promote",
      entityVersion: 2,
    });
    const outboxRecovered = await readChannelEditedMessagesSince(database, {
      requestId: `edited-since-outbox-${id}`,
      spaceId: space,
      channelId: seeded.channel,
      principal: { kind: "user", id: memberId },
      editedAfter: "2026-12-14T15:03:00.000Z",
      maxSequence: 250,
    });
    assert.deepEqual(
      outboxRecovered.entries.map((entry) => [entry.message.messageId, entry.notifyAgentsMaxVersion, entry.notifyMentionScope]),
      [["m-outbox-promote", 2, ""]],
    );

    // Lock-free run launch watermark persists and reads back via data.outbox without locking data.runs.
    const runId = `run-wm-${id}`;
    const expectedWatermark = {
      snapshotAt: "2026-12-14T15:00:35.358Z",
      contentRevision: 2,
      snapshotFromSequence: 1,
      editedVersions: { "m-outbox-promote": 2 },
    };
    await recordRunLaunchContextWatermark(database, {
      requestId: `wm-write-${id}`,
      spaceId: space,
      runId,
      watermark: expectedWatermark,
    });
    const storedWatermark = await readRunLaunchContextWatermark(database, {
      requestId: `wm-read-${id}`,
      spaceId: space,
      runId,
    });
    assert.deepEqual(storedWatermark, expectedWatermark);

    // Multi-recipient directed edits on one block preserve every notifying version & scope in ascending order.
    const multiId = `m-multi-${id}`;
    await appendTestBlock(repo, { ...seeded, messageId: multiId, body: "draft" });
    await editBlock(multiId, 1, "@codex:1 review db", "2026-12-14T15:00:39.000Z", true, "@codex:1");
    await editBlock(multiId, 2, "@codex:1 review db @other:8 review ui", "2026-12-14T15:00:40.000Z", true, "@other:8");
    const multiRead = await readChannelEditedMessagesSince(database, {
      requestId: `multi-read-${id}`,
      spaceId: space,
      channelId: seeded.channel,
      principal: { kind: "user", id: seeded.user },
      editedAfter: "2026-12-14T15:00:38.500Z",
      maxSequence: 100,
    });
    const multiEntry = multiRead.entries.find((e) => e.message.messageId === multiId);
    assert.ok(multiEntry);
    assert.deepEqual(
      multiEntry.notifyingEdits.map((n) => [n.version, n.mentionScope, n.body, typeof n.bodyHash === "string" && n.bodyHash.length > 0]),
      [
        [2, "@codex:1", "@codex:1 review db", true],
        [3, "@other:8", "@codex:1 review db @other:8 review ui", true],
      ],
    );

    await assert.rejects(
      () => readChannelEditedMessagesSince(database, {
        requestId: `edited-since-closed-${id}`,
        spaceId: space,
        channelId: closedCh,
        principal: { kind: "user", id: memberId },
        editedAfter: "2026-12-14T15:00:35.000Z",
        maxSequence: 4,
      }),
      (error) => error && error.status === 403,
    );
  } finally {
    if (space) {
      for (const table of ["outbox", "idempotency_keys", "channel_content_counters", "message_mutations", "messages", "channels", "space_members", "spaces"]) {
        await admin.query(`DELETE FROM data.${table} WHERE space_id=$1`, [space]).catch(() => {});
      }
      await admin.query("DELETE FROM control.space_placement WHERE space_id=$1", [space]).catch(() => {});
    }
    await close();
  }
});

integration("outbox notification recovery preserves independent edits with equal message IDs in two Spaces", async () => {
  const { client, session: database, close } = await connectedAuthority();
  const repo = new PostgresMessageRepository(database);
  const sharedMessageId = crypto.randomUUID();
  const editedAt = "2026-12-14T15:00:36.000Z";
  const spaces = [];
  try {
    for (const index of [1, 2]) {
      const seeded = await seedTestMessageChannel(client, {
        prefix: "edit-promote-iso", id: crypto.randomUUID(), spaceName: `Isolation ${index}`,
      });
      spaces.push(seeded.space);
      const scope = {
        spaceId: seeded.space, channelId: seeded.channel,
        principal: { kind: "user", id: seeded.user },
      };
      await appendTestBlock(repo, { ...seeded, messageId: sharedMessageId });
      await repo.updatePrepared({
        ...scope, messageId: sharedMessageId, expectedEntityVersion: 1, requestId: crypto.randomUUID(),
        commandId: crypto.randomUUID(), requestDigest: TEST_MESSAGE_HASH,
        prepared: preparedTestMessage("complete"), editedAt, nextBody: "complete",
        wakeMentionScope: null,
      });
      await seedLegacyPromotion(client, {
        requestId: crypto.randomUUID(), spaceId: seeded.space, channelId: seeded.channel,
        messageId: sharedMessageId, entityVersion: 2,
      });
      const result = await readChannelEditedMessagesSince(database, {
        ...scope, requestId: crypto.randomUUID(), maxSequence: 1, editedAfter: editedAt,
      });
      assert.equal(result.entries[0]?.notifyAgentsMaxVersion, 2, `missing wake in Space ${index}`);
    }

    // Long spaceId + messageId must never truncate entityVersion in the hashed outbox key:
    // a v2 fallback promotion must NOT promote a subsequent silent v3 edit.
    const longSeeded = await seedTestMessageChannel(client, {
      prefix: "edit-long", id: crypto.randomUUID().padEnd(84, "x"), spaceName: "LongId",
    });
    spaces.push(longSeeded.space);
    const longScope = {
      spaceId: longSeeded.space, channelId: longSeeded.channel,
      principal: { kind: "user", id: longSeeded.user },
    };
    const longMessageId = "m".repeat(Math.max(32, 300 - `edit-notify:${longSeeded.space}:`.length));
    await appendTestBlock(repo, { ...longSeeded, messageId: longMessageId });
    for (const expectedEntityVersion of [1, 2]) {
      const body = expectedEntityVersion === 1 ? "approved" : "silent";
      await repo.updatePrepared({
        ...longScope, messageId: longMessageId, expectedEntityVersion,
        requestId: crypto.randomUUID(), commandId: crypto.randomUUID(), requestDigest: TEST_MESSAGE_HASH,
        prepared: preparedTestMessage(body), nextBody: body,
        editedAt: `2026-12-14T15:00:3${expectedEntityVersion}.000Z`, wakeMentionScope: null,
      });
      if (expectedEntityVersion === 1) {
        await seedLegacyPromotion(client, {
          requestId: crypto.randomUUID(), spaceId: longSeeded.space, channelId: longSeeded.channel,
          messageId: longMessageId, entityVersion: 2,
        });
      }
    }
    const longResult = await readChannelEditedMessagesSince(database, {
      ...longScope, requestId: crypto.randomUUID(), maxSequence: 1, editedAfter: "2026-12-14T15:00:30.000Z",
    });
    assert.deepEqual(longResult.entries[0]?.notifyingEdits?.map((e) => e.version), [2]);
  } finally {
    try {
      for (const table of ["outbox", "idempotency_keys", "channel_content_counters", "message_mutations",
        "messages", "channels", "space_members", "spaces"]) {
        await client.query(`DELETE FROM data.${table} WHERE space_id = ANY($1::text[])`, [spaces]);
      }
      await client.query("DELETE FROM control.space_placement WHERE space_id = ANY($1::text[])", [spaces]);
    } finally {
      await close();
    }
  }
});
