import assert from "node:assert/strict";
import test from "node:test";
import {
  allocateBalancedPagePositions,
  cleanNotionExportMarkdown,
  csvToMarkdownTable,
  extractNotionIdFromUrl,
  notionBlocksToMarkdown,
  notionDatabaseToMarkdown,
  notionMigratedPageId,
  notionMigrationSpaceId,
  normalizeNotionId,
  pageFileEntry,
  pageFileReference,
  pageFileReferences,
  parseCsvRows,
  parseNotionExportEntries,
  parsePageFile,
  planNotionMigrationTree,
  rewriteNotionMarkdownLinks,
  stripNotionIdSuffix,
} from "../dist/index.js";

const HASH = "a".repeat(64);
const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-5[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/u;

test("deterministic Notion migration page & space IDs are stable and space-scoped", async () => {
  const idA = await notionMigratedPageId("space-1", "notion:11111111-1111-1111-1111-111111111111");
  const idA2 = await notionMigratedPageId("space-1", "notion:11111111-1111-1111-1111-111111111111");
  const idB = await notionMigratedPageId("space-2", "notion:11111111-1111-1111-1111-111111111111");
  assert.match(idA, UUID_RE);
  assert.equal(idA, idA2);
  assert.notEqual(idA, idB);

  const spaceA = await notionMigrationSpaceId("user-1", "import-key-1");
  const spaceA2 = await notionMigrationSpaceId("user-1", "import-key-1");
  const spaceB = await notionMigrationSpaceId("user-2", "import-key-1");
  const spaceC = await notionMigrationSpaceId("user-1", "import-key-2");
  assert.match(spaceA, UUID_RE);
  assert.match(spaceC, UUID_RE);
  assert.equal(spaceA, spaceA2);
  assert.notEqual(spaceA, spaceB);
  assert.notEqual(spaceA, spaceC);
  assert.equal(
    normalizeNotionId("1a2b3c4d5e6f7a8b9c0d1e2f3a4b5c6d"),
    "1a2b3c4d-5e6f-7a8b-9c0d-1e2f3a4b5c6d",
  );
});

test("planNotionMigrationTree handles cycles, orphans, wrapper root, depth clamping, and page budget", async () => {
  const plan = await planNotionMigrationTree(
    [
      { sourceKey: "child", parentSourceKey: "root", title: "Child" },
      { sourceKey: "root", parentSourceKey: "missing-parent", title: "Root" },
      { sourceKey: "cyc-a", parentSourceKey: "cyc-b", title: "Cycle A" },
      { sourceKey: "cyc-b", parentSourceKey: "cyc-a", title: "Cycle B" },
    ],
    {
      spaceId: "space-1",
      existingPageCount: 4_997,
      maxPages: 5_000,
      parentDepth: 62,
      maxDepth: 64,
      wrapInRootTitle: "Notion Import",
      wrapSourceKey: "notion-root:import",
    },
  );
  // 1 wrapper + 4 nodes = 5 > remaining budget (3)
  assert.equal(plan.remainingBudget, 3);
  assert.equal(plan.exceedsPageLimit, true);
  assert.equal(plan.cyclesBroken, 1);
  // Wrapper is depth 63, root & cyc-a are depth 64, child & cyc-b are clamped from 65 -> 64
  assert.equal(plan.depthClampedCount, 2);
  const byKey = new Map(plan.nodes.map((n) => [n.sourceKey, n]));
  assert.equal(byKey.get("notion-root:import")?.depth, 63);
  assert.equal(byKey.get("root")?.effectiveParentSourceKey, "notion-root:import");
  assert.equal(byKey.get("child")?.depth, 64);
  // Parents always precede children
  const indexByKey = new Map(plan.nodes.map((n, i) => [n.sourceKey, i]));
  for (const node of plan.nodes) {
    if (node.effectiveParentSourceKey) {
      assert.ok(
        indexByKey.get(node.effectiveParentSourceKey) < indexByKey.get(node.sourceKey),
        `${node.effectiveParentSourceKey} must precede ${node.sourceKey}`,
      );
    }
  }
});

test("parseNotionExportEntries handles nested folders, 32-hex IDs, _all.csv dedup, and row linking", () => {
  assert.deepEqual(stripNotionIdSuffix("Product Roadmap 1a2b3c4d5e6f7a8b9c0d1e2f3a4b5c6d"), {
    title: "Product Roadmap",
    notionId: "1a2b3c4d-5e6f-7a8b-9c0d-1e2f3a4b5c6d",
  });

  const parsed = parseNotionExportEntries([
    {
      path: "Export-abc/Engineering 11111111111111111111111111111111.md",
      text: "# Engineering\n\n<aside>\nImportant note\n</aside>\n\nSee [Tasks](Engineering%2011111111111111111111111111111111/Tasks%2022222222222222222222222222222222.csv).",
    },
    {
      path: "Export-abc/Engineering 11111111111111111111111111111111/Tasks 22222222222222222222222222222222.csv",
      text: "Name,Status\nShip Migration,Done\n",
    },
    {
      path: "Export-abc/Engineering 11111111111111111111111111111111/Tasks 22222222222222222222222222222222_all.csv",
      text: 'Name,Status,Notes\nShip Migration,Done,"Line 1\nLine ""2"""\n',
    },
    {
      path: "Export-abc/Engineering 11111111111111111111111111111111/Tasks 22222222222222222222222222222222/Ship Migration 33333333333333333333333333333333.md",
      text: "# Ship Migration\n\n![diagram](Ship%20Migration%2033333333333333333333333333333333/arch.png)",
    },
    {
      path: "Export-abc/Engineering 11111111111111111111111111111111/Tasks 22222222222222222222222222222222/Ship Migration 33333333333333333333333333333333/arch.png",
    },
  ]);

  assert.equal(parsed.pages.length, 3);
  const eng = parsed.pages.find((p) => p.title === "Engineering");
  const tasks = parsed.pages.find((p) => p.title === "Tasks");
  const row = parsed.pages.find((p) => p.title === "Ship Migration");
  assert.ok(eng && tasks && row);
  assert.equal(eng.parentSourceKey, null);
  assert.equal(tasks.parentSourceKey, eng.sourceKey);
  assert.equal(tasks.sourceKind, "database");
  assert.equal(row.parentSourceKey, tasks.sourceKey);
  assert.equal(row.sourceKind, "database_row");
  assert.match(eng.rawBody, /^> Important note/mu);
  assert.equal(parsed.assetPaths.length, 1);

  const csvRows = parseCsvRows(tasks.rawBody);
  assert.equal(csvRows.length, 2);
  assert.equal(csvRows[1][2], 'Line 1\nLine "2"');
  const table = csvToMarkdownTable(tasks.rawBody, {
    rowPageIdByTitle: new Map([["ship migration", "aaaaaaaa-aaaa-5aaa-8aaa-aaaaaaaaaaaa"]]),
  });
  assert.match(table.markdown, /\| page:aaaaaaaa-aaaa-5aaa-8aaa-aaaaaaaaaaaa \| Done \| Line 1<br>Line "2" \|/u);
});

test("rewriteNotionMarkdownLinks rewrites relative, notion.so, and asset links while ignoring code blocks", () => {
  const targetId = "bbbbbbbb-bbbb-5bbb-8bbb-bbbbbbbbbbbb";
  const result = rewriteNotionMarkdownLinks(
    [
      "See [Spec](Spec%2011111111111111111111111111111111.md#plan) and [Doc](https://www.notion.so/team/Spec-11111111111111111111111111111111).",
      "Inline code `[Spec](Spec%2011111111111111111111111111111111.md)` stays untouched.",
      "```md",
      "[Spec](Spec%2011111111111111111111111111111111.md)",
      "```",
      "![shot](assets/shot.png) and [report.pdf](assets/report.pdf)",
    ].join("\n"),
    {
      currentPath: "Engineering/Overview.md",
      pageIdByExportPath: new Map([["engineering/spec 11111111111111111111111111111111.md", targetId]]),
      pageIdByNotionId: new Map([["11111111-1111-1111-1111-111111111111", targetId]]),
      titleByPageId: new Map([[targetId, "Spec"]]),
      resolveAsset: (assetPath) =>
        assetPath.endsWith(".png")
          ? { url: `xmatrix:page-media/${HASH}.png`, inlineImage: true }
          : { url: `xmatrix:page-file/${HASH}.pdf`, inlineImage: false },
    },
  );
  assert.match(result.markdown, /See page:bbbbbbbb-bbbb-5bbb-8bbb-bbbbbbbbbbbb#plan and Doc \(page:bbbbbbbb-bbbb-5bbb-8bbb-bbbbbbbbbbbb\)\./u);
  assert.match(result.markdown, /Inline code `\[Spec\]\(Spec%2011111111111111111111111111111111\.md\)` stays untouched\./u);
  assert.match(result.markdown, /```md\n\[Spec\]\(Spec%2011111111111111111111111111111111\.md\)\n```/u);
  assert.match(result.markdown, new RegExp(`!\\[shot\\]\\(xmatrix:page-media/${HASH}\\.png\\)`));
  assert.match(result.markdown, new RegExp(`\\[report\\.pdf\\]\\(xmatrix:page-file/${HASH}\\.pdf\\)`));
  assert.deepEqual(result.referencedAssets, ["Engineering/assets/shot.png", "Engineering/assets/report.pdf"]);
  assert.equal(cleanNotionExportMarkdown("<details><summary>More</summary>\nHello\n</details>"), "**More**\n\nHello");
});

test("notionBlocksToMarkdown converts blocks, discovers nested child pages/databases, and formats databases", () => {
  const childPageUuid = "44444444-4444-4444-4444-444444444444";
  const childDbUuid = "55555555-5555-5555-5555-555555555555";
  const mappedChild = "cccccccc-cccc-5ccc-8ccc-cccccccccccc";
  const map = new Map([[childPageUuid, mappedChild]]);

  const rendered = notionBlocksToMarkdown(
    [
      {
        id: "b1",
        type: "heading_1",
        heading_1: { rich_text: [{ type: "text", plain_text: "Overview" }] },
      },
      {
        id: "b2",
        type: "callout",
        callout: {
          icon: { type: "emoji", emoji: "💡" },
          rich_text: [
            { type: "text", plain_text: "Check ", annotations: { bold: true } },
            { type: "mention", plain_text: "Sub", mention: { type: "page", page: { id: childPageUuid } } },
          ],
        },
      },
      {
        id: "b3",
        type: "to_do",
        to_do: { checked: true, rich_text: [{ type: "text", plain_text: "Done item" }] },
      },
      {
        id: childPageUuid,
        type: "child_page",
        child_page: { title: "Sub Page" },
      },
      {
        id: childDbUuid,
        type: "child_database",
        child_database: { title: "Sprint Board" },
      },
      {
        id: "b4",
        type: "image",
        image: { type: "file", file: { url: "https://prod-files-secure.s3.us-west-2.amazonaws.com/x/pic.png" }, caption: [] },
      },
    ],
    {
      parentNotionId: "11111111-1111-1111-1111-111111111111",
      pageIdByNotionId: map,
    },
  );

  assert.match(rendered.markdown, /^## Overview/mu);
  assert.match(rendered.markdown, /> 💡 \*\*Check\*\* page:cccccccc-cccc-5ccc-8ccc-cccccccccccc/u);
  assert.match(rendered.markdown, /- \[x\] Done item/u);
  assert.equal(rendered.discoveredChildren.length, 2);
  assert.deepEqual(
    rendered.discoveredChildren.map((c) => [c.kind, c.id, c.title]),
    [
      ["page", childPageUuid, "Sub Page"],
      ["database", childDbUuid, "Sprint Board"],
    ],
  );
  assert.equal(rendered.mediaRefs.length, 1);
  assert.equal(rendered.mediaRefs[0].sourceType, "file");

  const dbMd = notionDatabaseToMarkdown(
    {
      object: "database",
      properties: {
        Name: { type: "title" },
        Status: { type: "status" },
        Related: { type: "relation" },
      },
    },
    [
      {
        id: childPageUuid,
        properties: {
          Name: { type: "title", title: [{ plain_text: "Sub Page" }] },
          Status: { type: "status", status: { name: "Active" } },
          Related: { type: "relation", relation: [{ id: childPageUuid }] },
        },
      },
    ],
    map,
  );
  assert.match(dbMd, /\| page:cccccccc-cccc-5ccc-8ccc-cccccccccccc \| Active \| page:cccccccc-cccc-5ccc-8ccc-cccccccccccc \|/u);
});

test("page-file attachment helpers allow safe binary types and reject HTML/SVG", () => {
  const ref = pageFileReference(HASH, "application/pdf", "spec.pdf");
  assert.equal(ref, `xmatrix:page-file/${HASH}.pdf`);
  assert.equal(parsePageFile(ref)?.mimeType, "application/pdf");
  assert.equal(pageFileEntry(`${HASH}.svg`), null);
  assert.equal(pageFileEntry(`${HASH}.html`), null);
  assert.deepEqual(
    pageFileReferences(`See [spec](xmatrix:page-file/${HASH}.pdf) and [bad](xmatrix:page-file/${HASH}.svg)`),
    [`${HASH}.pdf`],
  );
});

test("allocateBalancedPagePositions allocates 5,000 siblings in one batch and 50x100 sequential batches", () => {
  const single = allocateBalancedPagePositions(5_000, null, null);
  assert.equal(single.length, 5_000);
  for (let i = 1; i < single.length; i++) {
    assert.ok(single[i - 1] < single[i], `single batch out of order at ${i}`);
  }
  assert.ok(Math.max(...single.map((p) => p.length)) <= 4);

  const multi = [];
  let tail = null;
  for (let batch = 0; batch < 50; batch++) {
    const chunk = allocateBalancedPagePositions(100, tail, null);
    assert.equal(chunk.length, 100);
    if (tail !== null) assert.ok(tail < chunk[0], `batch ${batch} must sort after previous tail`);
    for (let i = 1; i < chunk.length; i++) {
      assert.ok(chunk[i - 1] < chunk[i], `batch ${batch} out of order at ${i}`);
    }
    tail = chunk.at(-1);
    multi.push(...chunk);
  }
  assert.equal(new Set(multi).size, 5_000);
  assert.ok(Math.max(...multi.map((p) => p.length)) <= 20);
});

test("Notion Markdown cell escaping escapes backslashes alongside pipes and parsers stay O(n) on adversarial inputs", () => {
  const csvMd = csvToMarkdownTable('Path,Pattern\n"C:\\tmp\\","foo\\|bar|baz"\n');
  assert.match(csvMd.markdown, /\| C:\\\\tmp\\\\ \| foo\\\\\\\|bar\\\|baz \|/u);

  const apiDbMd = notionDatabaseToMarkdown(
    { object: "database", properties: { Path: { type: "title" }, Pattern: { type: "rich_text" } } },
    [
      {
        id: "11111111-1111-1111-1111-111111111111",
        properties: {
          Path: { type: "title", title: [{ plain_text: "C:\\tmp\\" }] },
          Pattern: { type: "rich_text", rich_text: [{ plain_text: "foo\\|bar|baz" }] },
        },
      },
    ],
    new Map(),
  );
  assert.match(apiDbMd, /\| C:\\\\tmp\\\\ \| foo\\\\\\\|bar\\\|baz \|/u);

  assert.equal(
    extractNotionIdFromUrl("https://team.notion.site/Spec-1a2b3c4d5e6f7a8b9c0d1e2f3a4b5c6d?pvs=4"),
    "1a2b3c4d-5e6f-7a8b-9c0d-1e2f3a4b5c6d",
  );

  const start = performance.now();
  assert.equal(extractNotionIdFromUrl("http://notion.so/".repeat(2_000)), null);
  assert.deepEqual(stripNotionIdSuffix(`${"\t".repeat(25_000)}x`), { title: "x", notionId: null });
  const emptyCtx = {
    currentPath: "Root/Doc.md",
    pageIdByExportPath: new Map(),
    pageIdByNotionId: new Map(),
  };
  const brackets = "[\\".repeat(5_000);
  const parens = "[]((".repeat(5_000);
  assert.equal(rewriteNotionMarkdownLinks(brackets, emptyCtx).markdown, brackets);
  assert.equal(rewriteNotionMarkdownLinks(parens, emptyCtx).markdown, parens);
  const elapsedMs = performance.now() - start;
  assert.ok(elapsedMs < 300, `expected linear Notion migration parsing, took ${elapsedMs.toFixed(1)}ms`);
});
