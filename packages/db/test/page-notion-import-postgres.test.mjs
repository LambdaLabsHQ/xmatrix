import { postgresDatabase as database, connectionString, integration } from "./postgres-database.fixture.mjs";
import assert from "node:assert/strict";
import { Client } from "pg";
import { PageControlError, PostgresPageRepository } from "../dist/index.js";

async function seedSpace(client, id) {
  const spaceId = `${id}-space`;
  const ownerId = `${id}-owner`;
  const memberId = `${id}-member`;
  const viewerId = `${id}-viewer`;
  await client.query(`INSERT INTO control.postgres_shards (shard_id,state,capacity_class,created_at,updated_at)
    VALUES ('shard-0','active','test',now(),now()) ON CONFLICT DO NOTHING`);
  await client.query(`INSERT INTO control.space_placement
    (space_id,shard_id,placement_epoch,state,target_shard_id,plan_class,created_at,updated_at)
    VALUES ($1,'shard-0',1,'active',NULL,'test',now(),now())`, [spaceId]);
  await client.query(`INSERT INTO data.spaces
    (space_id,owner_user_id,name,search_rank_sequence,version,metadata_json,created_at,updated_at)
    VALUES ($1,$2,'Notion Import Test',$1,1,'{}',now(),now())`, [spaceId, ownerId]);
  for (const [userId, role] of [[ownerId, "owner"], [memberId, "member"], [viewerId, "viewer"]]) {
    await client.query(`INSERT INTO data.space_members (space_id,user_id,role,version,created_at,updated_at)
      VALUES ($1,$2,$3,1,now(),now())`, [spaceId, userId, role]);
  }
  return { spaceId, ownerId, memberId, viewerId };
}

integration("PostgresPageRepository.importNotionPages enforces budget, same-title isolation, idempotency, visibility, and 650+ siblings", async () => {
  const client = new Client({ connectionString });
  await client.connect();
  const ids = await seedSpace(client, `notion-imp-${Date.now()}`);
  const repo = new PostgresPageRepository(database(client), { blocksEnabled: true });
  const owner = { kind: "user", id: ids.ownerId, label: "Owner" };
  const member = { kind: "user", id: ids.memberId, label: "Member" };
  const viewer = { kind: "user", id: ids.viewerId, label: "Viewer" };

  try {
    // 1. Pre-existing unrelated page with the same title "Roadmap"
    const existing = await repo.create({
      requestId: "req-existing-1",
      spaceId: ids.spaceId,
      principal: owner,
      title: "Roadmap",
      body: "# Roadmap\n\nOriginal Space content that must never be modified.\n",
    });

    // 2. Authorization checks
    await assert.rejects(
      () => repo.inspectNotionImportTarget({ requestId: "req-v", spaceId: ids.spaceId, principal: viewer }),
      (err) => err instanceof PageControlError && err.status === 403,
    );
    await assert.rejects(
      () => repo.inspectNotionImportTarget({ requestId: "req-m-root", spaceId: ids.spaceId, principal: member }),
      (err) => err instanceof PageControlError && err.code === "page_root_admin_only",
    );

    // 3. Fail-closed total page budget check (existing 1 + planned 5000 > 5000)
    await assert.rejects(
      () =>
        repo.importNotionPages({
          requestId: "req-budget-fail",
          spaceId: ids.spaceId,
          principal: owner,
          plannedNewPages: 5_000,
          pages: [{ sourceKey: "notion:p-over", parentSourceKey: null, title: "Over", body: "Nope" }],
        }),
      (err) => err instanceof PageControlError && err.code === "page_limit_exceeded" && err.status === 409,
    );

    // 4. Import hierarchy including same-title "Roadmap" + restricted subtree + 650 siblings under one database
    const rootBatch = await repo.importNotionPages({
      requestId: "req-batch-1",
      spaceId: ids.spaceId,
      principal: owner,
      accessMode: "restricted",
      pages: [
        { sourceKey: "notion:roadmap", parentSourceKey: null, title: "Roadmap", body: "Imported Notion roadmap." },
        { sourceKey: "notion:db-tasks", parentSourceKey: "notion:roadmap", title: "Tasks DB", body: "| Name |\n| --- |" },
      ],
    });
    assert.equal(rootBatch.created, 2);
    const roadmapImportedId = rootBatch.pages[0].pageId;
    assert.notEqual(roadmapImportedId, existing.page.pageId);

    // Verify existing "Roadmap" is untouched
    const existingRead = await repo.read({
      requestId: "req-read-existing",
      spaceId: ids.spaceId,
      pageId: existing.page.pageId,
      principal: owner,
    });
    assert.match(existingRead.page.body, /Original Space content that must never be modified/u);

    // Verify restricted accessMode hides imported subtree from non-admin Space member
    const memberTree = await repo.tree({ requestId: "req-member-tree", spaceId: ids.spaceId, principal: member });
    assert.equal(memberTree.pages.some((p) => p.pageId === roadmapImportedId), false);
    assert.equal(memberTree.pages.some((p) => p.pageId === existing.page.pageId), true);

    // 5. Re-import same pages: skip preserves content, update creates new revision only when changed
    const skipped = await repo.importNotionPages({
      requestId: "req-dup-skip",
      spaceId: ids.spaceId,
      principal: owner,
      onDuplicate: "skip",
      pages: [{ sourceKey: "notion:roadmap", parentSourceKey: null, title: "Roadmap", body: "Changed text" }],
    });
    assert.equal(skipped.skipped, 1);
    assert.equal(skipped.created, 0);

    const unchanged = await repo.importNotionPages({
      requestId: "req-dup-unchanged",
      spaceId: ids.spaceId,
      principal: owner,
      onDuplicate: "update",
      pages: [{ sourceKey: "notion:roadmap", parentSourceKey: null, title: "Roadmap", body: "Imported Notion roadmap." }],
    });
    assert.equal(unchanged.unchanged, 1);
    assert.equal(unchanged.updated, 0);

    const updated = await repo.importNotionPages({
      requestId: "req-dup-update",
      spaceId: ids.spaceId,
      principal: owner,
      onDuplicate: "update",
      pages: [{ sourceKey: "notion:roadmap", parentSourceKey: null, title: "Roadmap", body: "Updated Notion roadmap v2." }],
    });
    assert.equal(updated.updated, 1);
    assert.equal(updated.pages[0].headRevision, 2);

    // 5b. preserveExisting protects an existing page's body & revision when attachment upload fails under onDuplicate=update
    const preserved = await repo.importNotionPages({
      requestId: "req-dup-preserve",
      spaceId: ids.spaceId,
      principal: owner,
      onDuplicate: "update",
      pages: [{ sourceKey: "notion:roadmap", parentSourceKey: null, title: "Roadmap", body: "Broken relative link ![x](a.png)", preserveExisting: true }],
    });
    assert.equal(preserved.skipped, 1);
    assert.equal(preserved.updated, 0);
    assert.equal(preserved.pages[0].headRevision, 2);
    const readAfterPreserve = await repo.read({
      requestId: "req-read-preserved",
      spaceId: ids.spaceId,
      pageId: updated.pages[0].pageId,
      principal: owner,
    });
    assert.match(readAfterPreserve.page.body, /Updated Notion roadmap v2\./u);

    // 5c. repairUnmodified repairs an unmodified r1 page under onDuplicate=skip, while preserving r2+ human-edited pages
    const repairUnmodifiedOk = await repo.importNotionPages({
      requestId: "req-repair-r1",
      spaceId: ids.spaceId,
      principal: owner,
      onDuplicate: "skip",
      pages: [
        { sourceKey: "notion:db-tasks", parentSourceKey: "notion:roadmap", title: "Tasks", body: "Repaired with attachment xmatrix:page-file/a.pdf", repairUnmodified: true },
        { sourceKey: "notion:roadmap", parentSourceKey: null, title: "Roadmap", body: "Should NOT overwrite r2", repairUnmodified: true },
      ],
    });
    assert.equal(repairUnmodifiedOk.updated, 1);
    assert.equal(repairUnmodifiedOk.skipped, 1);
    assert.equal(repairUnmodifiedOk.pages[0].headRevision, 2);
    assert.equal(repairUnmodifiedOk.pages[1].headRevision, 2);
    const readRepaired = await repo.read({
      requestId: "req-read-repaired",
      spaceId: ids.spaceId,
      pageId: repairUnmodifiedOk.pages[0].pageId,
      principal: owner,
    });
    assert.match(readRepaired.page.body, /xmatrix:page-file\/a\.pdf/u);

    // 6. Import 650 database rows under ONE parent across 7 batches (exceeds old ~595 sequential ceiling!)
    for (let batch = 0; batch < 7; batch++) {
      const start = batch * 100;
      const count = batch === 6 ? 50 : 100;
      const rows = Array.from({ length: count }, (_, idx) => ({
        sourceKey: `notion:row-${start + idx}`,
        parentSourceKey: "notion:db-tasks",
        title: `Task ${start + idx + 1}`,
        body: `Row ${start + idx + 1}`,
      }));
      const res = await repo.importNotionPages({
        requestId: `req-rows-${batch}`,
        spaceId: ids.spaceId,
        principal: owner,
        pages: rows,
      });
      assert.equal(res.created, count);
    }

    const ownerTree = await repo.tree({ requestId: "req-owner-tree", spaceId: ids.spaceId, principal: owner });
    assert.equal(ownerTree.pages.length, 1 + 2 + 650);
  } finally {
    await client.end();
  }
});
