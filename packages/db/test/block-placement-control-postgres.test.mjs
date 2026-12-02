import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import test from "node:test";
import { MAX_BLOCK_CROSS_CONTAINER_PLACEMENTS } from "@xmatrix/protocol";
import {
  BlockPlacementError,
  createAuthorityDatabase,
  PostgresBlockPlacementRepository,
  PostgresPageRepository,
} from "../dist/index.js";
import { doesTransferWidenExposure } from "../dist/block-placement-control.js";
import { integration, isolatedPostgres } from "./postgres-database.fixture.mjs";

async function seedChannel(client, spaceId, channelId, mode) {
  await client.query(
    `INSERT INTO data.channels
       (channel_id, space_id, name, name_key, mode, search_rank_sequence, version, metadata_json, created_at, updated_at)
     VALUES ($1, $2, $1, $1, $3, $1, 1, '{}'::jsonb, now(), now())`,
    [channelId, spaceId, mode],
  );
  await client.query(
    `INSERT INTO control.channel_space_routes
       (channel_id, space_id, shard_id, placement_epoch, entity_version, state, updated_at)
     VALUES ($1, $2, 'shard-0', 1, 1, 'active', now())`,
    [channelId, spaceId],
  );
}

async function seedChannelBlock(client, {
  spaceId,
  channelId,
  messageId,
  seq,
  authorKind = "user",
  authorId,
  blockKind = "prose",
  body,
}) {
  await client.query(
    `INSERT INTO data.messages (
       space_id, message_id, channel_id, timeline_sequence, entity_version,
       author_kind, author_id, message_kind, payload_kind,
       container_kind, block_kind, home_container_id,
       content_hash, body_hash, payload_ref, preview_json,
       sent_at, created_at, updated_at, search_rank_sequence
     )
     VALUES ($1,$2,$3,$4,1,$5,$6,'xmatrix.message.text','hot-inline','channel',$7,$3,
       encode(sha256(convert_to($8,'UTF8')),'hex'),
       encode(sha256(convert_to($8,'UTF8')),'hex'),
       'inline:' || encode(sha256(convert_to($8,'UTF8')),'hex'),
       jsonb_build_object('body', $8::text, 'bodyPreview', left($8::text, 500)),
       now(), now(), now(), 'msg:' || $2)`,
    [spaceId, messageId, channelId, seq, authorKind, authorId, blockKind, body],
  );
}

async function seedRegisteredAgentRun(client, { spaceId, ownerUserId, channelId, suffix, execKey }) {
  const instanceId = `${channelId}:${suffix}`;
  const runId = `${instanceId}#1`;
  const machineId = `mach-${suffix}`;
  const limits = JSON.stringify({ workspaces: [], models: [], secrets: [], capabilities: [] });
  await client.query(
    `INSERT INTO data.runs (run_id, owner_user_id, channel_id, status, version, metadata_json, created_at, updated_at)
     VALUES ($1, $2, $3, 'running', 1, jsonb_build_object('executionKey', $4::text), now(), now())`,
    [runId, ownerUserId, channelId, execKey],
  );
  await client.query(
    `INSERT INTO data.instances (instance_id, run_id, channel_id, channel_instance_id, status, version, created_at, updated_at)
     VALUES ($1, $2, $3, $4, 'online', 1, now(), now())`,
    [instanceId, runId, channelId, Number(suffix)],
  );
  await client.query(
    `INSERT INTO control.entity_space_routes
       (entity_kind, entity_id, space_id, shard_id, placement_epoch, entity_version, route_version, state, updated_at)
     VALUES ('run', $1, $2, 'shard-0', 1, 1, 1, 'active', now())`,
    [runId, spaceId],
  );
  await client.query(
    `INSERT INTO data.agent_registrations (owner_user_id, machine_id, harness, version, created_at, updated_at)
     VALUES ($1, $2, 'claude', 1, now(), now()) ON CONFLICT DO NOTHING`,
    [ownerUserId, machineId],
  );
  await client.query(
    `INSERT INTO data.space_agent_registrations
       (space_id, owner_user_id, machine_id, harness, display_name, configuration_json, version, created_at, updated_at)
     VALUES ($1, $2, $3, 'claude', 'claude', '{}', 1, now(), now()) ON CONFLICT DO NOTHING`,
    [spaceId, ownerUserId, machineId],
  );
  await client.query(
    `INSERT INTO data.space_agent_registration_access
       (space_id, owner_user_id, machine_id, harness, grant_state, grant_revision, grant_limits,
        policy_state, policy_revision, policy_limits, updated_at)
     VALUES ($1, $2, $3, 'claude', 'active', 1, $4::jsonb, 'enabled', 1, $4::jsonb, now()) ON CONFLICT DO NOTHING`,
    [spaceId, ownerUserId, machineId, limits],
  );
  await client.query(
    `INSERT INTO data.run_agent_registrations
       (run_id, space_id, owner_user_id, machine_id, harness, actor_user_id, allocation_id, authorization_digest,
        grant_revision, grant_execution_revision, policy_revision, policy_execution_revision, requested_json)
     VALUES ($1, $2, $3, $4, 'claude', $3, $5, repeat('a', 64), 1, 1, 1, 1, $6::jsonb)`,
    [runId, spaceId, ownerUserId, machineId, `alloc-${suffix}`, limits],
  );
  return {
    kind: "agent",
    id: instanceId,
    label: `agent-${suffix}`,
    runProof: { runId, instanceId, executionKey: execKey },
  };
}

async function seedPhase4Space(client, spaceId, users) {
  await client.query(
    `INSERT INTO control.postgres_shards VALUES ('shard-0','active','shard-0',now(),now()) ON CONFLICT DO NOTHING`,
  );
  await client.query(
    `INSERT INTO control.space_placement (space_id,shard_id,placement_epoch,state,plan_class,created_at,updated_at)
     VALUES ($1,'shard-0',1,'active','standard',now(),now())`,
    [spaceId],
  );
  await client.query(
    `INSERT INTO data.spaces (space_id,owner_user_id,name,search_rank_sequence,version,metadata_json,created_at,updated_at)
     VALUES ($1,$2,'Phase4',$1,1,'{}',now(),now())`,
    [spaceId, users[0].id],
  );
  for (const user of users) {
    await client.query(
      `INSERT INTO data.space_members (space_id,user_id,role,display_name,email,version,created_at,updated_at)
       VALUES ($1,$2,$3,$4,$5,1,now(),now())`,
      [spaceId, user.id, user.role, user.name, user.email],
    );
  }
}

async function seedClosedAndOpenChannels(client, spaceId, closedId, openId, grantedUserId) {
  await seedChannel(client, spaceId, closedId, "closed");
  await seedChannel(client, spaceId, openId, "open");
  await client.query(
    `INSERT INTO data.channel_access (space_id, channel_id, subject_kind, subject_id, grant_version, created_at, updated_at)
     VALUES ($1, $2, 'user', $3, 1, now(), now())`,
    [spaceId, closedId, grantedUserId],
  );
}

test("doesTransferWidenExposure fails closed on restricted/open/guest/public surface transitions", () => {
  const closedChannel = {
    containerId: "ch-closed",
    containerKind: "channel",
    level: "restricted",
    isRestricted: true,
    isPublished: false,
    hasGuests: false,
    granteeKeys: ["user:u1"],
  };
  const openChannel = {
    containerId: "ch-open",
    containerKind: "channel",
    level: "open",
    isRestricted: false,
    isPublished: false,
    hasGuests: false,
    granteeKeys: [],
  };
  const restrictedPage = {
    containerId: "pg-restricted",
    containerKind: "page",
    level: "restricted",
    isRestricted: true,
    isPublished: false,
    hasGuests: false,
    granteeKeys: ["user:u1"],
  };
  const guestPage = {
    containerId: "pg-guest",
    containerKind: "page",
    level: "guest_shared",
    isRestricted: false,
    isPublished: false,
    hasGuests: true,
    granteeKeys: ["guest:ext@example.com"],
  };
  const publicPage = {
    containerId: "pg-public",
    containerKind: "page",
    level: "public",
    isRestricted: false,
    isPublished: true,
    hasGuests: false,
    granteeKeys: [],
  };

  assert.equal(doesTransferWidenExposure(closedChannel, openChannel).widens, true);
  assert.equal(doesTransferWidenExposure(closedChannel, publicPage).widens, true);
  assert.equal(doesTransferWidenExposure(closedChannel, restrictedPage).widens, true);
  assert.equal(doesTransferWidenExposure(openChannel, guestPage).widens, true);
  assert.equal(doesTransferWidenExposure(openChannel, publicPage).widens, true);
  assert.equal(doesTransferWidenExposure(guestPage, publicPage).widens, true);
  // Narrowing or identical exposure never requires admin escalation.
  assert.equal(doesTransferWidenExposure(openChannel, closedChannel).widens, false);
  assert.equal(doesTransferWidenExposure(publicPage, openChannel).widens, false);
  assert.equal(
    doesTransferWidenExposure(closedChannel, { ...closedChannel, containerId: "ch-closed-2", granteeKeys: [] }).widens,
    false,
  );
  assert.equal(
    doesTransferWidenExposure(closedChannel, { ...closedChannel, containerId: "ch-closed-2", granteeKeys: ["user:u1", "user:u2"] }).widens,
    true,
  );
});

integration("Phase 4 PostgreSQL five-subject §2.2 permission matrix, write-only move/unplace, suggest-only, and instant revocation", async (t) => {
  const suffix = randomUUID().slice(0, 8);
  const pg = await isolatedPostgres("block_place_matrix");
  t.after(() => pg.close());
  const db = createAuthorityDatabase({ shardId: "shard-0", connectionString: pg.url.toString() });

  const spaceId = `sp-p4m-${suffix}`;
  const ownerId = `u-owner-${suffix}`;
  const memberAId = `u-mema-${suffix}`;
  const memberBId = `u-memb-${suffix}`;
  const viewerId = `u-view-${suffix}`;
  await seedPhase4Space(pg.client, spaceId, [
    { id: ownerId, role: "owner", name: "Owner", email: "owner@example.com" },
    { id: memberAId, role: "member", name: "MemberA", email: "mema@example.com" },
    { id: memberBId, role: "member", name: "MemberB", email: "memb@example.com" },
    { id: viewerId, role: "viewer", name: "Viewer", email: "viewer@example.com" },
  ]);

  const owner = { kind: "user", id: ownerId, label: "Owner" };
  const memberA = { kind: "user", id: memberAId, label: "MemberA" };
  const memberB = { kind: "user", id: memberBId, label: "MemberB" };
  const guest = { kind: "guest", email: "guest@example.com" };
  const anonPublic = { kind: "public" };

  // Channels: closed (private) + open.
  const chClosed = `ch-closed-${suffix}`;
  const chOpen = `ch-open-${suffix}`;
  await seedClosedAndOpenChannels(pg.client, spaceId, chClosed, chOpen, memberAId);

  // Two registered Agent Runs:
  //   - agentUnauth: started in chOpen, owned by memberB (no grant to chClosed or restricted Page).
  //   - agentAuth: started in chClosed, owned by owner (has access to chClosed & restricted Page).
  const agentUnauth = await seedRegisteredAgentRun(pg.client, {
    spaceId, ownerUserId: memberBId, channelId: chOpen, suffix: "1", execKey: "ek-unauth",
  });
  const agentAuth = await seedRegisteredAgentRun(pg.client, {
    spaceId, ownerUserId: ownerId, channelId: chClosed, suffix: "2", execKey: "ek-auth",
  });

  // Pages (blocks mode): restricted (memberA read-only + agent_suggest_only), public, guest-shared.
  const pageRepo = new PostgresPageRepository(db, {
    creditsWaivedSpaceId: spaceId,
    isBlockStorageEnabled: () => true,
    mirrorPageRevisions: false,
  });
  const restrictedPage = (await pageRepo.create({
    requestId: "create-restricted",
    spaceId,
    principal: owner,
    body: "# Secret Spec\n\nRestricted secret spec paragraph.\n",
  })).page.pageId;
  await pageRepo.update({
    requestId: "restrict-page",
    spaceId,
    pageId: restrictedPage,
    principal: owner,
    accessMode: "restricted",
    agentSuggestOnly: true,
    access: [{ userId: memberAId, access: "read" }],
  });

  const publicPage = (await pageRepo.create({
    requestId: "create-public",
    spaceId,
    principal: owner,
    body: "# Public Guide\n\nPublic visible guidance paragraph.\n",
  })).page.pageId;
  await pageRepo.publish({
    requestId: "pub-page",
    spaceId,
    pageId: publicPage,
    principal: owner,
    published: true,
  });

  const sharedPage = (await pageRepo.create({
    requestId: "create-shared",
    spaceId,
    principal: owner,
    body: "# Guest Shared Page\n\nShared overview for external reader.\n",
  })).page.pageId;
  await pg.client.query(
    `INSERT INTO data.page_guests (space_id, page_id, email, invited_by_user_id, created_at)
     VALUES ($1, $2, 'guest@example.com', $3, now())`,
    [spaceId, sharedPage, ownerId],
  );

  // Locate block IDs on restrictedPage and publicPage, and seed Channel blocks.
  const restrictedBlockId = (await pg.client.query(
    `SELECT block_id FROM data.container_blocks WHERE space_id=$1 AND container_id=$2 AND removed_at IS NULL ORDER BY local_sequence ASC`,
    [spaceId, restrictedPage],
  )).rows[1].block_id;
  const publicBlockId = (await pg.client.query(
    `SELECT block_id FROM data.container_blocks WHERE space_id=$1 AND container_id=$2 AND removed_at IS NULL ORDER BY local_sequence ASC`,
    [spaceId, publicPage],
  )).rows[1].block_id;

  const closedBlockId = `blk-closed-${suffix}`;
  const turnBlockId = `blk-turn-${suffix}`;
  await seedChannelBlock(pg.client, {
    spaceId, channelId: chClosed, messageId: closedBlockId, seq: 1,
    authorId: ownerId, blockKind: "prose", body: "CONFIDENTIAL_CLOSED_CHANNEL_FACT",
  });
  await seedChannelBlock(pg.client, {
    spaceId, channelId: chOpen, messageId: turnBlockId, seq: 1,
    authorId: ownerId, blockKind: "turn", body: "Original speaker turn statement",
  });

  const repo = new PostgresBlockPlacementRepository(db);

  // 1. Blind place of unreadable private block fails closed as 404.
  await assert.rejects(
    repo.placeBlock({
      requestId: "blind-place",
      spaceId,
      principal: memberB,
      blockId: closedBlockId,
      targetContainerId: chOpen,
    }),
    (err) => err instanceof BlockPlacementError && err.code === "block_not_found" && err.status === 404,
  );

  // 2. Owner places private channel block & restricted page block into publicPage, sharedPage, and chOpen.
  for (const targetContainerId of [publicPage, sharedPage, chOpen]) {
    await repo.placeBlock({ requestId: `place-c-${targetContainerId}`, spaceId, principal: owner, blockId: closedBlockId, targetContainerId });
    await repo.placeBlock({ requestId: `place-r-${targetContainerId}`, spaceId, principal: owner, blockId: restrictedBlockId, targetContainerId });
  }
  await repo.placeBlock({ requestId: "place-pub-shared", spaceId, principal: owner, blockId: publicBlockId, targetContainerId: sharedPage });
  await repo.placeBlock({ requestId: "place-pub-open", spaceId, principal: owner, blockId: publicBlockId, targetContainerId: chOpen });
  await repo.placeBlock({ requestId: "place-turn-pub", spaceId, principal: owner, blockId: turnBlockId, targetContainerId: publicPage });

  // 3. Five-subject joint read checks:
  // (a) Public anonymous reader on publicPage: sees ONLY publicPage's own blocks;
  //     closedChannel, openChannel (turnBlockId), and restrictedPage blocks are HIDDEN!
  const publicView = await repo.listContainerBlocks({
    requestId: "list-public", spaceId, principal: anonPublic, containerId: publicPage,
  });
  const publicIds = new Set(publicView.blocks.map((b) => b.blockId));
  assert.equal(publicIds.has(publicBlockId), true);
  assert.equal(publicIds.has(closedBlockId), false, "private channel block must be hidden from public reader");
  assert.equal(publicIds.has(restrictedBlockId), false, "restricted page block must be hidden from public reader");
  assert.equal(publicIds.has(turnBlockId), false, "channel block must never leak on public page");

  // Also verify PostgresPageRepository.publicRead does NOT leak externally placed restricted page block into page.body!
  const pubDoc = await pageRepo.publicRead({ requestId: "pub-read-body", spaceId, pageId: publicPage });
  assert.equal(pubDoc.page.body.includes("Restricted secret spec"), false);
  assert.equal(pubDoc.page.body.includes("CONFIDENTIAL_CLOSED_CHANNEL_FACT"), false);

  // (b) External guest on sharedPage: sees sharedPage's own blocks + publicPage block;
  //     closedChannel and restrictedPage blocks are HIDDEN!
  const guestView = await repo.listContainerBlocks({
    requestId: "list-guest", spaceId, principal: guest, containerId: sharedPage,
  });
  const guestIds = new Set(guestView.blocks.map((b) => b.blockId));
  assert.equal(guestIds.has(publicBlockId), true, "guest may see public-home block placed on shared page");
  assert.equal(guestIds.has(closedBlockId), false, "guest must never see closed channel block");
  assert.equal(guestIds.has(restrictedBlockId), false, "guest must never see restricted page block");

  // (c) Unauthorized Agent Run (agentUnauth) reading chOpen: sees publicBlockId, NOT closedBlockId or restrictedBlockId.
  const unauthAgentView = await repo.listContainerBlocks({
    requestId: "list-agent-unauth", spaceId, principal: agentUnauth, containerId: chOpen,
  });
  const unauthAgentIds = new Set(unauthAgentView.blocks.map((b) => b.blockId));
  assert.equal(unauthAgentIds.has(publicBlockId), true);
  assert.equal(unauthAgentIds.has(closedBlockId), false, "unauthorized Agent Run must not see closed channel block");
  assert.equal(unauthAgentIds.has(restrictedBlockId), false, "unauthorized Agent Run must not see restricted page block");

  // (d) memberB searching chOpen for confidential term returns 0 hits.
  const membSearch = await repo.searchContainerBlocks({
    requestId: "search-memb", spaceId, principal: memberB, containerId: chOpen, query: "CONFIDENTIAL_CLOSED_CHANNEL_FACT",
  });
  assert.equal(membSearch.blocks.length, 0);

  // (e) memberA reading chOpen sees closedBlockId AND restrictedBlockId, with exact capability flags!
  const memAView = await repo.listContainerBlocks({
    requestId: "list-mema", spaceId, principal: memberA, containerId: chOpen,
  });
  const restrictedInOpen = memAView.blocks.find((b) => b.blockId === restrictedBlockId);
  assert.ok(restrictedInOpen);
  assert.equal(restrictedInOpen.canEditContent, false, "read-only on home restricted page -> cannot edit content");
  assert.equal(restrictedInOpen.canMoveOrUnplace, true, "writable on chOpen -> CAN move/unplace");

  // 4. Write-only on placement container B (`chOpen`): memberA CANNOT edit restrictedBlockId content,
  //    but CAN move it and unplace it without touching home content!
  await assert.rejects(
    repo.editPlacedBlockContent({
      requestId: "mema-edit-forbidden",
      spaceId,
      principal: memberA,
      containerId: chOpen,
      blockId: restrictedBlockId,
      body: "Attempted unauthorized content overwrite",
    }),
    (err) => err instanceof BlockPlacementError && err.code === "block_home_write_forbidden" && err.status === 403,
  );
  const moved = await repo.movePlacedBlock({
    requestId: "mema-move-ok",
    spaceId,
    principal: memberA,
    containerId: chOpen,
    blockId: restrictedBlockId,
    afterBlockId: closedBlockId,
  });
  assert.equal(moved.event.eventKind, "move");
  const unplaced = await repo.unplaceBlock({
    requestId: "mema-unplace-ok",
    spaceId,
    principal: memberA,
    containerId: chOpen,
    blockId: restrictedBlockId,
  });
  assert.equal(unplaced.event.eventKind, "remove");
  // Home block in restrictedPage is still untouched!
  const homeCheck = await repo.readContainerBlock({
    requestId: "home-still-intact", spaceId, principal: owner, containerId: restrictedPage, blockId: restrictedBlockId,
  });
  assert.match(homeCheck.block.body, /Restricted secret spec paragraph/);

  // 5. `block_kind = 'turn'` author-only rule: memberA has write on chOpen, still forbidden from editing owner's turn!
  await assert.rejects(
    repo.editPlacedBlockContent({
      requestId: "turn-non-author",
      spaceId,
      principal: memberA,
      containerId: publicPage,
      blockId: turnBlockId,
      body: "Tampered turn",
    }),
    (err) => err instanceof BlockPlacementError && err.code === "block_turn_author_only" && err.status === 403,
  );

  // 6. `agent_suggest_only` rule: agentAuth edits restrictedBlockId FROM publicPage -> lands as suggestion!
  const suggestion = await repo.editPlacedBlockContent({
    requestId: "agent-suggest",
    spaceId,
    principal: agentAuth,
    containerId: publicPage,
    blockId: restrictedBlockId,
    body: "Agent proposed refinement",
  });
  assert.equal(suggestion.kind, "suggestion");
  assert.equal(suggestion.entityVersion, 1, "suggestion must not advance head entity_version");
  const revRows = (await pg.client.query(
    `SELECT kind, body, source_container_id FROM data.block_revisions WHERE space_id=$1 AND block_id=$2 ORDER BY revision DESC LIMIT 1`,
    [spaceId, restrictedBlockId],
  )).rows;
  assert.equal(revRows[0].kind, "suggestion");
  assert.equal(revRows[0].body, "Agent proposed refinement");
  assert.equal(revRows[0].source_container_id, publicPage);

  // 7. Instant revocation: memberA reads closedBlockId from chOpen -> revoke chClosed grant -> immediately hidden!
  const beforeRevoke = await repo.readContainerBlock({
    requestId: "before-revoke", spaceId, principal: memberA, containerId: chOpen, blockId: closedBlockId,
  });
  assert.equal(beforeRevoke.block.blockId, closedBlockId);
  await pg.client.query(
    `DELETE FROM data.channel_access WHERE space_id=$1 AND channel_id=$2 AND subject_id=$3`,
    [spaceId, chClosed, memberAId],
  );
  await assert.rejects(
    repo.readContainerBlock({
      requestId: "after-revoke", spaceId, principal: memberA, containerId: chOpen, blockId: closedBlockId,
    }),
    (err) => err instanceof BlockPlacementError && err.code === "block_not_found" && err.status === 404,
  );
});

integration("Phase 4 PostgreSQL transfer_home exposure-widening confirmation, 32-placement cap, and delivery_cursors/fanout isolation", async (t) => {
  const suffix = randomUUID().slice(0, 8);
  const pg = await isolatedPostgres("block_place_cap");
  t.after(() => pg.close());
  const db = createAuthorityDatabase({ shardId: "shard-0", connectionString: pg.url.toString() });

  const spaceId = `sp-p4c-${suffix}`;
  const ownerId = `u-own-${suffix}`;
  const memberAId = `u-ma-${suffix}`;
  const memberBId = `u-mb-${suffix}`;
  await seedPhase4Space(pg.client, spaceId, [
    { id: ownerId, role: "owner", name: "Owner", email: "own@example.com" },
    { id: memberAId, role: "member", name: "MemberA", email: "ma@example.com" },
    { id: memberBId, role: "member", name: "MemberB", email: "mb@example.com" },
  ]);

  const [owner, memberA, memberB] = [
    { kind: "user", id: ownerId, label: "Owner" },
    { kind: "user", id: memberAId, label: "MemberA" },
    { kind: "user", id: memberBId, label: "MemberB" },
  ];

  const chClosed = `ch-priv-${suffix}`;
  const chOpen = `ch-pub-${suffix}`;
  await seedClosedAndOpenChannels(pg.client, spaceId, chClosed, chOpen, memberAId);

  // Seed baseline delivery_cursors in chOpen to prove zero drift across all Phase 4 operations.
  await pg.client.query(
    `INSERT INTO data.delivery_cursors (space_id, subject_id, channel_id, acknowledged_sequence, version, updated_at)
     VALUES ($1, $2, $3, 42, 1, now())`,
    [spaceId, `user:${memberAId}`, chOpen],
  );

  const blockId = `blk-main-${suffix}`;
  await seedChannelBlock(pg.client, {
    spaceId, channelId: chClosed, messageId: blockId, seq: 1,
    authorId: ownerId, blockKind: "prose", body: "Initial home content",
  });

  const repo = new PostgresBlockPlacementRepository(db);

  // 1. Place into chOpen and verify fanout audience includes ONLY joint-authorized Humans (owner + memberA, NOT memberB).
  await repo.placeBlock({ requestId: "p-open", spaceId, principal: owner, blockId, targetContainerId: chOpen });
  const fanout = await repo.resolveNonHomeFanoutTargets({ requestId: "fanout-1", spaceId, blockId });
  assert.ok(fanout);
  assert.equal(fanout.targets.length, 1);
  assert.equal(fanout.targets[0].containerId, chOpen);
  assert.deepEqual([...fanout.targets[0].recipientUserIds].sort(), [memberAId, ownerId].sort());
  assert.equal(fanout.targets[0].recipientUserIds.includes(memberBId), false);

  // 2. 10 consecutive content edits advance entity_version without touching chOpen's delivery_cursors!
  for (let i = 1; i <= 10; i++) {
    const edited = await repo.editPlacedBlockContent({
      requestId: `edit-${i}`,
      spaceId,
      principal: owner,
      containerId: chOpen,
      blockId,
      body: `Updated content iteration ${i}`,
    });
    assert.equal(edited.entityVersion, i + 1);
    assert.equal(edited.nonHomeTargets.length, 1);
  }
  const cursorAfterEdits = (await pg.client.query(
    `SELECT acknowledged_sequence FROM data.delivery_cursors WHERE space_id=$1 AND channel_id=$2`,
    [spaceId, chOpen],
  )).rows[0];
  assert.equal(Number(cursorAfterEdits.acknowledged_sequence), 42, "non-home delivery_cursors must never drift");

  // 3. Hard cap of 32 non-home cross-container placements:
  //    Already have 1 (chOpen); add 31 more -> total 32 succeeds; 33rd rejected with 409!
  const extraChannels = [];
  for (let idx = 2; idx <= MAX_BLOCK_CROSS_CONTAINER_PLACEMENTS + 1; idx++) {
    const cid = `ch-cap-${idx}-${suffix}`;
    extraChannels.push(cid);
    await seedChannel(pg.client, spaceId, cid, "open");
  }
  for (let i = 0; i < MAX_BLOCK_CROSS_CONTAINER_PLACEMENTS - 1; i++) {
    await repo.placeBlock({
      requestId: `cap-place-${i}`,
      spaceId,
      principal: owner,
      blockId,
      targetContainerId: extraChannels[i],
    });
  }
  const overflowChannel = extraChannels[MAX_BLOCK_CROSS_CONTAINER_PLACEMENTS - 1];
  await assert.rejects(
    repo.placeBlock({
      requestId: "cap-overflow",
      spaceId,
      principal: owner,
      blockId,
      targetContainerId: overflowChannel,
    }),
    (err) => err instanceof BlockPlacementError && err.code === "block_placement_limit_exceeded" && err.status === 409,
  );
  // Unplacing one frees a slot so the 33rd target now succeeds.
  await repo.unplaceBlock({
    requestId: "cap-free",
    spaceId,
    principal: owner,
    containerId: extraChannels[0],
    blockId,
  });
  await repo.placeBlock({
    requestId: "cap-retry-ok",
    spaceId,
    principal: owner,
    blockId,
    targetContainerId: overflowChannel,
  });

  // 4. `transfer_home` from closed -> open (widens exposure):
  //    (a) Non-admin memberA (even with write on BOTH chClosed and chOpen) is rejected with 403!
  await assert.rejects(
    repo.transferHome({
      requestId: "xfer-nonadmin",
      spaceId,
      principal: memberA,
      blockId,
      targetContainerId: chOpen,
      confirmExposureWidening: true,
    }),
    (err) => err instanceof BlockPlacementError && err.code === "transfer_home_admin_required" && err.status === 403,
  );
  //    (b) Admin without explicit confirmation is rejected with 409!
  await assert.rejects(
    repo.transferHome({
      requestId: "xfer-unconfirmed",
      spaceId,
      principal: owner,
      blockId,
      targetContainerId: chOpen,
    }),
    (err) => err instanceof BlockPlacementError && err.code === "transfer_home_confirmation_required" && err.status === 409,
  );
  //    (c) Admin with `confirmExposureWidening: true` succeeds!
  const transferred = await repo.transferHome({
    requestId: "xfer-confirmed",
    spaceId,
    principal: owner,
    blockId,
    targetContainerId: chOpen,
    confirmExposureWidening: true,
  });
  assert.equal(transferred.transferred, true);
  assert.equal(transferred.widensExposure, true);
  assert.equal(transferred.newHomeContainerId, chOpen);

  // Now memberB can read the block in chOpen because its home is chOpen!
  const membNowReads = await repo.readContainerBlock({
    requestId: "memb-after-xfer", spaceId, principal: memberB, containerId: chOpen, blockId,
  });
  assert.equal(membNowReads.block.homeContainerId, chOpen);

  // 5. Narrowing `transfer_home` (open -> closed) by non-admin memberA with dual write succeeds without admin confirmation
  //    and immediately hides the block in chOpen from memberB!
  const narrowed = await repo.transferHome({
    requestId: "xfer-narrow",
    spaceId,
    principal: memberA,
    blockId,
    targetContainerId: chClosed,
  });
  assert.equal(narrowed.transferred, true);
  assert.equal(narrowed.widensExposure, false);
  assert.equal(narrowed.newHomeContainerId, chClosed);
  await assert.rejects(
    repo.readContainerBlock({
      requestId: "memb-after-narrow", spaceId, principal: memberB, containerId: chOpen, blockId,
    }),
    (err) => err instanceof BlockPlacementError && err.code === "block_not_found" && err.status === 404,
  );
});
