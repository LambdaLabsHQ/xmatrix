import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { DatabaseSync } from "node:sqlite";
import { test } from "node:test";
import { forAll, forAllAsync } from "./pbt.mjs";
import * as NM from "../dist/notion-migration.js";
import * as NAM from "../dist/notion-api-markdown.js";
import * as WK from "../dist/workspace-import-knowledge.js";
import * as WW from "../dist/workspace-import-workspaces.js";

function buildSqliteBytes(setupSql) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "proto-sqlite-"));
  const file = path.join(dir, "state.sqlite");
  try {
    const db = new DatabaseSync(file);
    setupSql(db);
    db.close();
    return new Uint8Array(fs.readFileSync(file));
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
  }
}

test("notion-migration deterministic UUIDv5, CSV, link rewriting, and plan (seeded PBT)", async () => {
  await forAllAsync(301, 50, (r) => [r.id("space"), r.id("src-a"), r.id("src-b")], async ([spaceId, a, b]) => {
    const id1 = await NM.notionMigratedPageId(spaceId, a);
    const id2 = await NM.notionMigratedPageId(spaceId, a);
    assert.equal(id1, id2);
    assert.match(id1, /^[0-9a-f]{8}-[0-9a-f]{4}-5[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/u);
    if (a !== b) assert.notEqual(id1, await NM.notionMigratedPageId(spaceId, b));
  });

  forAll(302, 50, (r) => r.array(2, 5, () => r.array(2, 4, () => r.word())), (grid) => {
    const csv = grid.map((row) => row.map((c) => `"${c}"`).join(",")).join("\n");
    const parsed = NM.parseCsvRows(csv);
    assert.equal(parsed.length, grid.length);
    const md = NM.csvToMarkdownTable(csv);
    assert.ok(md.markdown.includes("|"));
    assert.equal(md.rowCount, grid.length - 1);
  });

  const nid = "a1b2c3d4e5f678901234567890abcdef";
  const cid = "11111111222233334444555566667777";
  assert.equal(NM.extractNotionIdFromUrl(`https://www.notion.so/My-Page-${nid}`), NM.normalizeNotionId(nid));
  assert.deepEqual(NM.stripNotionIdSuffix(`Roadmap ${nid}`), { title: "Roadmap", notionId: NM.normalizeNotionId(nid) });
  const parsed = NM.parseNotionExportEntries([
    { path: `Root ${nid}.md`, text: `# Root\n\nSee [Child](Root%20${nid}/Child%20${cid}.md) and ![pic](Root%20${nid}/img.png)` },
    { path: `Root ${nid}/Child ${cid}.md`, text: "# Child\n\nLeaf content\n\nSee https://www.notion.so/Root-" + nid },
    { path: `Root ${nid}/Tasks ${"2".repeat(32)}.csv`, text: "Name,Status,Owner\nShip v5,Done,Ada\n\"Fix, bug\",Open,Bob" },
    { path: `Root ${nid}/img.png`, bytes: Uint8Array.from([137, 80, 78, 71]) },
  ]);
  const plan = await NM.planNotionMigrationTree(parsed.pages, { spaceId: "space-1", existingPageCount: 0, wrapInRootTitle: "Notion Export" });
  assert.ok(plan.nodes.length >= 4);
  const byTitle = new Map(plan.nodes.map((n) => [n.title, n]));
  assert.equal(byTitle.get("Child")?.effectiveParentSourceKey, byTitle.get("Root")?.sourceKey);

  // Cycle breaking, depth clamping, maxPages truncation, link & asset rewriting
  const cyclic = await NM.planNotionMigrationTree([
    { sourceKey: "a", parentSourceKey: "b", title: "A", sourceKind: "page" },
    { sourceKey: "b", parentSourceKey: "a", title: "B", sourceKind: "page" },
    { sourceKey: "c", parentSourceKey: "b", title: "C", sourceKind: "page" },
    { sourceKey: "d", parentSourceKey: "c", title: "D", sourceKind: "page" },
  ], { spaceId: "space-1", existingPageCount: 0, maxDepth: 2, maxPages: 3 });
  assert.ok(cyclic.cyclesBroken >= 1);
  assert.ok(cyclic.depthClampedCount >= 1);
  assert.equal(cyclic.exceedsPageLimit, true);
  const rewritten = NM.rewriteNotionMarkdownLinks(
    "See [Child](Child.md) and ![img](img.png) and https://www.notion.so/Page-" + nid,
    {
      currentPath: `Root ${nid}/index.md`,
      pageIdByExportPath: new Map([[`root ${nid}/child.md`, "p-child"]]),
      pageIdByNotionId: new Map([[NM.normalizeNotionId(nid), "p-root"]]),
      resolveAsset: () => ({ url: "xmatrix:page-media/abc.png", inlineImage: true }),
    },
  );
  assert.ok(rewritten.markdown.includes("page:p-root") || rewritten.markdown.includes("xmatrix:page-media"));
});

test("notion-api-markdown covers every Notion block type and rich-text annotation", () => {
  const rt = (content, annotations = {}, href = null) => ({
    type: "text", plain_text: content, text: { content, link: href ? { url: href } : null }, annotations, href,
  });
  const ctx = { pageIdByNotionId: new Map(), mediaUrlBySource: new Map(), warnings: [] };
  const { markdown: md } = NAM.notionBlocksToMarkdown([
    { id: "1", type: "heading_1", heading_1: { rich_text: [rt("Main Title")] } },
    { id: "2", type: "heading_2", heading_2: { rich_text: [rt("Sub")] } },
    { id: "3", type: "heading_3", heading_3: { rich_text: [rt("Sub3")] } },
    { id: "4", type: "paragraph", paragraph: { rich_text: [rt("bold", { bold: true }), rt(" "), rt("it", { italic: true }), rt(" "), rt("code", { code: true }), rt(" "), rt("del", { strikethrough: true }), rt(" "), rt("link", {}, "https://example.com")] } },
    { id: "5", type: "bulleted_list_item", bulleted_list_item: { rich_text: [rt("bullet")] }, children: [{ id: "5a", type: "bulleted_list_item", bulleted_list_item: { rich_text: [rt("nested")] } }] },
    { id: "6", type: "numbered_list_item", numbered_list_item: { rich_text: [rt("one")] } },
    { id: "7", type: "to_do", to_do: { checked: true, rich_text: [rt("done")] } },
    { id: "8", type: "code", code: { language: "typescript", rich_text: [rt("const x = 1;")] } },
    { id: "9", type: "quote", quote: { rich_text: [rt("quoted")] } },
    { id: "10", type: "callout", callout: { icon: { type: "emoji", emoji: "💡" }, rich_text: [rt("tip")] } },
    { id: "11", type: "divider", divider: {} },
    { id: "12", type: "toggle", toggle: { rich_text: [rt("details")] }, children: [{ id: "12a", type: "paragraph", paragraph: { rich_text: [rt("inside")] } }] },
    { id: "13", type: "table", table: { has_column_header: true }, children: [
      { id: "13a", type: "table_row", table_row: { cells: [[rt("K")], [rt("V")]] } },
      { id: "13b", type: "table_row", table_row: { cells: [[rt("a")], [rt("1")]] } },
    ] },
    { id: "14", type: "image", image: { type: "external", external: { url: "https://img.test/a.png" }, caption: [rt("cap")] } },
    { id: "15", type: "bookmark", bookmark: { url: "https://example.com", caption: [rt("Site")] } },
    { id: "16", type: "equation", equation: { expression: "E=mc^2" } },
    { id: "17", type: "child_page", child_page: { title: "Subpage" } },
    { id: "18", type: "child_database", child_database: { title: "Tasks DB" } },
    { id: "19", type: "embed", embed: { url: "https://embed.test/1", caption: [rt("emb")] } },
    { id: "20", type: "video", video: { type: "external", external: { url: "https://vid.test/a.mp4" }, caption: [] } },
    { id: "21", type: "file", file: { type: "file", file: { url: "https://f.test/a.zip" }, name: "a.zip", caption: [] } },
    { id: "22", type: "pdf", pdf: { type: "external", external: { url: "https://f.test/a.pdf" }, caption: [] } },
    { id: "23", type: "audio", audio: { type: "external", external: { url: "https://f.test/a.mp3" }, caption: [] } },
    { id: "24", type: "link_preview", link_preview: { url: "https://gh.test/pr/1" } },
    { id: "25", type: "table_of_contents", table_of_contents: {} },
    { id: "26", type: "breadcrumb", breadcrumb: {} },
    { id: "27", type: "synced_block", synced_block: {}, children: [{ id: "27a", type: "paragraph", paragraph: { rich_text: [rt("synced")] } }] },
    { id: "28", type: "column_list", column_list: {}, children: [{ id: "28a", type: "column", column: {}, children: [{ id: "28b", type: "paragraph", paragraph: { rich_text: [rt("col1")] } }] }] },
    { id: "29", type: "paragraph", paragraph: { rich_text: [
      { type: "mention", plain_text: "Ref", mention: { type: "page", page: { id: "11111111-2222-3333-4444-555555555555" } }, annotations: {} },
      { type: "mention", plain_text: "@Ada", mention: { type: "user", user: { name: "Ada" } }, annotations: {} },
      { type: "mention", plain_text: "2026-01-01", mention: { type: "date", date: { start: "2026-01-01", end: "2026-01-02" } }, annotations: {} },
      { type: "equation", plain_text: "x^2", equation: { expression: "x^2" }, annotations: {} },
    ] } },
    { id: "30", type: "unsupported", unsupported: {} },
  ], ctx);
  for (const expected of ["# Main Title", "**bold**", "`code`", "- [x] done", "```typescript", "💡", "E=mc^2", "| K | V |", "synced", "col1"]) {
    assert.ok(md.includes(expected), `missing ${expected}`);
  }
  assert.equal(NAM.notionObjectTitle({ properties: { Name: { type: "title", title: [rt("Hello")] } } }), "Hello");
  const propsMd = NAM.notionPagePropertiesToMarkdown({
    properties: {
      Title: { type: "title", title: [rt("T")] },
      Text: { type: "rich_text", rich_text: [rt("R")] },
      Num: { type: "number", number: 42 },
      Sel: { type: "select", select: { name: "High" } },
      Multi: { type: "multi_select", multi_select: [{ name: "A" }, { name: "B" }] },
      Status: { type: "status", status: { name: "Done" } },
      Date: { type: "date", date: { start: "2026-01-01", end: "2026-01-05" } },
      Check: { type: "checkbox", checkbox: true },
      Url: { type: "url", url: "https://a.test" },
      Email: { type: "email", email: "a@b.test" },
      Phone: { type: "phone_number", phone_number: "+123" },
      People: { type: "people", people: [{ name: "Ada" }] },
      Files: { type: "files", files: [{ name: "f.pdf", type: "external", external: { url: "https://a.test/f.pdf" } }] },
      Rel: { type: "relation", relation: [{ id: "11111111-2222-3333-4444-555555555555" }] },
      F1: { type: "formula", formula: { type: "string", string: "ok" } },
      F2: { type: "formula", formula: { type: "number", number: 7 } },
      F3: { type: "formula", formula: { type: "boolean", boolean: false } },
      R1: { type: "rollup", rollup: { type: "number", number: 3 } },
      R2: { type: "rollup", rollup: { type: "array", array: [{ type: "number", number: 1 }] } },
      Created: { type: "created_time", created_time: "2026-01-01T00:00:00Z" },
      Edited: { type: "last_edited_time", last_edited_time: "2026-01-02T00:00:00Z" },
      Uid: { type: "unique_id", unique_id: { prefix: "TASK", number: 9 } },
    },
  }, new Map());
  assert.ok(propsMd.includes("High") && propsMd.includes("TASK-9"));
});

test("workspace-import-knowledge: Obsidian, Evernote ENEX, HTML/Google Docs, Generic Docs (seeded PBT)", async () => {
  const obs = WK.parseObsidianExport([
    { path: "Vault/Index.md", text: "---\ntitle: Home\n---\n# Ignored\nSee [[Notes/Guide#Intro|Read Guide]] and ![[pic.png]]" },
    { path: "Vault/Notes/Guide.md", text: "# Guide\nContent here." },
    { path: "Vault/assets/pic.png", bytes: Uint8Array.from([137, 80, 78, 71]) },
  ]);
  assert.ok(obs.pages.some((p) => p.title === "Home"));
  assert.ok(obs.pages.some((p) => p.title === "Guide"));

  const enex = `<?xml version="1.0" encoding="UTF-8"?><en-export><note><title>Meeting</title><created>20260101T120000Z</created><updated>20260102T120000Z</updated><tag>work</tag><tag>q1</tag><content><![CDATA[<en-note><div>Hello <b>world</b> <i>it</i> <code>x</code></div><en-todo checked="true"/>Done<en-todo checked="false"/>Todo<ul><li>one</li></ul><ol><li>first</li></ol><blockquote><p>quote</p></blockquote><pre><code>fn()</code></pre><en-media type="image/png" hash="deadbeef"/></en-note>]]></content><resource><data encoding="base64">iVBORw0KGgo=</data><mime>image/png</mime><resource-attributes><file-name>shot.png</file-name></resource-attributes></resource></note></en-export>`;
  const ev = WK.parseEvernoteExport([{ path: "notes.enex", text: enex }]);
  assert.equal(ev.pages.length, 1);
  assert.equal(ev.pages[0].title, "Meeting");
  assert.ok(ev.pages[0].rawBody.includes("**world**"));

  const html = "<h1>Doc Title</h1><h2>Sub</h2><p>Hello <em>there</em> <strong>bold</strong> <code>k</code> <a href=\"https://a.test\">link</a> <img src=\"a.png\" alt=\"pic\"/></p><blockquote><p>Q</p></blockquote><pre><code>x = 1 &amp; 2</code></pre><ul><li>a</li></ul><ol><li>b</li></ol><hr/><table><tr><th>A</th><th>B</th></tr><tr><td>1</td><td>2</td></tr></table>";
  assert.ok(WK.htmlToMarkdown(html).includes("# Doc Title"));
  const gdocs = WK.parseGenericDocsExport([
    { path: "Drive/Spec.html", text: html },
    { path: "Drive/Data.csv", text: "k,v\na,1" },
    { path: "Drive/notes.txt", text: "Plain text note" },
    { path: "Drive/a.png", bytes: Uint8Array.from([137, 80, 78, 71]) },
  ]);
  assert.ok(gdocs.pages.length >= 3);
  const docxMd = WK.parseDocxXmlToMarkdown({
    documentXml: `<w:document><w:body>
      <w:p><w:pPr><w:pStyle w:val="Heading1"/></w:pPr><w:r><w:t>Docx Title</w:t></w:r></w:p>
      <w:p><w:pPr><w:numPr><w:ilvl w:val="0"/><w:numId w:val="1"/></w:numPr></w:pPr><w:r><w:rPr><w:b/></w:rPr><w:t>Bold item</w:t></w:r></w:p>
      <w:p><w:hyperlink r:id="rId1"><w:r><w:t>Link</w:t></w:r></w:hyperlink></w:p>
      <w:tbl><w:tr><w:tc><w:p><w:r><w:t>H1</w:t></w:r></w:p></w:tc><w:tc><w:p><w:r><w:t>H2</w:t></w:r></w:p></w:tc></w:tr><w:tr><w:tc><w:p><w:r><w:t>V1</w:t></w:r></w:p></w:tc><w:tc><w:p><w:r><w:t>V2</w:t></w:r></w:p></w:tc></w:tr></w:tbl>
    </w:body></w:document>`,
    relsXml: `<Relationships><Relationship Id="rId1" Target="https://example.com"/></Relationships>`,
    numberingXml: `<w:numbering><w:abstractNum w:abstractNumId="0"><w:lvl w:ilvl="0"><w:numFmt w:val="bullet"/></w:lvl></w:abstractNum><w:num w:numId="1"><w:abstractNumId w:val="0"/></w:num></w:numbering>`,
  });
  assert.ok(docxMd.includes("# Docx Title") && docxMd.includes("- Bold item") && docxMd.includes("https://example.com"));

  await forAllAsync(303, 25, (r) => r.array(1, 5, (_, i) => ({
    path: `folder/${r.word()}-${i}.md`,
    text: `# ${r.sentence(1, 3)}\n\n${r.sentence(3, 8)}`,
  })), async (files) => {
    const parsed = WK.parseGenericDocsExport(files);
    const plan1 = await NM.planNotionMigrationTree(parsed.pages, { spaceId: "space-1", existingPageCount: 0 });
    const plan2 = await NM.planNotionMigrationTree(parsed.pages, { spaceId: "space-1", existingPageCount: 0 });
    assert.deepEqual(plan1.nodes.map((p) => p.pageId), plan2.nodes.map((p) => p.pageId));
  });
});

test("workspace-import-workspaces: Slack, Raft, Multica, T3 (JSON/CSV/SQLite), Orca", () => {
  const slack = WW.parseSlackExport([
    { path: "export/users.json", text: JSON.stringify([{ id: "U1", profile: { display_name: "Ada" } }]) },
    { path: "export/channels.json", text: JSON.stringify([{ id: "C1", name: "general", purpose: { value: "Main" }, topic: { value: "News" } }]) },
    { path: "export/general/2026-01-01.json", text: JSON.stringify([
      { ts: "1767225600.000100", user: "U1", text: "Hi <@U1> in <#C1|general> <https://a.test|link>" },
      { ts: "1767225660.000200", user: "U1", thread_ts: "1767225600.000100", text: "Reply!" },
    ]) },
  ]);
  assert.equal(slack.pages.length, 1);
  assert.ok(slack.pages[0].rawBody.includes("@Ada"));
  assert.ok(slack.pages[0].rawBody.includes("Reply!"));

  const raft = WW.parseRaftExport([
    { path: "raft.json", text: JSON.stringify({
      workspace: { id: "w1", name: "Team" },
      target: { id: "ch1", name: "dev" },
      notes: [{ id: "n1", title: "Note 1", content: "Body" }],
      messages: [
        { id: "m1", sender: { name: "Bob" }, text: "Hello", createdAt: "2026-01-01T00:00:00Z" },
        { id: "m2", sender: { name: "Ada" }, text: "Thread msg", thread: { id: "t1", title: "Bug" }, createdAt: "2026-01-01T00:01:00Z" },
      ],
    }) },
  ]);
  assert.ok(raft.pages.length >= 2);

  const multica = WW.parseMulticaExport([
    { path: "issues.csv", text: "id,title,status,project,description\nM-1,Fix login,open,Auth,Details" },
    { path: "export.json", text: JSON.stringify({
      projects: [{ id: "p1", name: "Core" }],
      agents: [{ id: "a1", name: "Bot", role: "dev" }],
      issues: [{ id: "M-2", title: "Add tests", projectId: "p1", description: "Desc", comments: [{ author: "Ada", body: "LGTM" }] }],
    }) },
  ]);
  assert.ok(multica.pages.some((p) => p.title === "Fix login"));
  assert.ok(multica.pages.some((p) => p.title === "Add tests"));

  const sqliteV2 = buildSqliteBytes((db) => {
    db.exec(`
      CREATE TABLE projection_projects (project_id TEXT PRIMARY KEY, title TEXT, workspace_root TEXT);
      CREATE TABLE projection_threads (thread_id TEXT PRIMARY KEY, project_id TEXT, title TEXT, model TEXT, created_at TEXT, updated_at TEXT);
      CREATE TABLE projection_thread_messages (message_id TEXT PRIMARY KEY, thread_id TEXT, turn_id TEXT, role TEXT, text TEXT, is_streaming INTEGER, created_at TEXT, updated_at TEXT);
      CREATE TABLE projection_thread_activities (activity_id TEXT PRIMARY KEY, thread_id TEXT, turn_id TEXT, kind TEXT, summary TEXT, payload_json TEXT, created_at TEXT);
      INSERT INTO projection_projects VALUES ('p1', 'Core', '/repo');
      INSERT INTO projection_threads VALUES ('t1', 'p1', 'SQLite Thread', 'gpt-5', '2026-01-01T00:00:00Z', '2026-01-01T01:00:00Z');
      INSERT INTO projection_thread_messages VALUES ('m1', 't1', 'turn1', 'user', 'Check DB', 0, '2026-01-01T00:00:00Z', '2026-01-01T00:00:00Z');
      INSERT INTO projection_thread_messages VALUES ('m2', 't1', 'turn1', 'assistant', 'Looks good', 0, '2026-01-01T00:01:00Z', '2026-01-01T00:01:00Z');
      INSERT INTO projection_thread_activities VALUES ('a1', 't1', 'turn1', 'tool', 'Ran tests', '{"ok":true}', '2026-01-01T00:00:30Z');
    `);
    for (let i = 3; i <= 90; i++) {
      db.prepare("INSERT INTO projection_thread_messages VALUES (?, 't1', 'turn1', 'assistant', ?, 0, '2026-01-01T00:02:00Z', '2026-01-01T00:02:00Z')")
        .run(`m${i}`, `Overflow filler message ${i} ${"x".repeat(80)}`);
    }
  });
  const t3 = WW.parseT3Export([
    { path: "t3.json", text: JSON.stringify({
      projects: [{ id: "pr1", name: "App" }],
      threads: [{ id: "th1", title: "Design", projectId: "pr1", messages: [{ id: "1", role: "user", text: "Plan it", createdAt: "2026-01-01T00:00:00Z" }] }],
    }) },
    { path: "chat.csv", text: "thread_id,title,role,text\ncsv1,CSV Chat,assistant,Hello" },
    { path: "state.sqlite", bytes: sqliteV2 },
  ]);
  assert.ok(t3.pages.some((p) => p.title === "Design"));
  assert.ok(t3.pages.some((p) => p.title === "CSV Chat"));
  assert.ok(t3.pages.some((p) => p.title === "SQLite Thread"));

  const orca = WW.parseOrcaExport([
    { path: "orca.json", text: JSON.stringify({
      ok: true,
      result: {
        project: { name: "xMatrix" },
        worktrees: [{
          id: "wt1", branch: "feat/x", baseBranch: "main", status: "open",
          diffComments: [{ author: "Ada", file: "a.ts", line: "10", body: "Check null", replies: [{ author: "Bob", body: "Fixed" }] }],
          entries: [{ role: "assistant", text: "Applied fix", timestamp: "2026-01-01T00:00:00Z" }],
          limited: true,
        }],
      },
    }) },
  ]);
  assert.ok(orca.pages.some((p) => p.rawBody.includes("Check null")));
});
