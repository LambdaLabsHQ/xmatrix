import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import test from "node:test";
import {
  htmlToMarkdown,
  parseDocxXmlToMarkdown,
  parseEvernoteExport,
  parseGenericDocsExport,
  parseObsidianExport,
} from "../dist/workspace-import-knowledge.js";

test("htmlToMarkdown covers headings, emphasis, code, lists, tables, checks, links", () => {
  const md = htmlToMarkdown(`<head><style>x{}</style><script>alert(1)</script></head>
    <h1>Title</h1>
    <p>Hello <strong>bold</strong> <em>em</em> <code>x &amp; y</code></p>
    <blockquote><p>quoted</p></blockquote>
    <div class="panel">note</div>
    <ul><li>a<ul><li>b</li></ul></li></ul>
    <input type="checkbox" checked> done
    <en-todo checked="false"/> later
    <pre><code>line</code></pre>
    <table><tr><th>A</th><th>B</th></tr><tr><td>1</td><td>2</td></tr></table>
    <p><a href="page.html">Go</a> <img alt="pic" src="a.png"></p>`);
  assert.match(md, /^# Title/u);
  assert.match(md, /\*\*bold\*\*/u);
  assert.match(md, /`x & y`/u);
  assert.match(md, /> quoted/u);
  assert.match(md, /> note/u);
  assert.match(md, /- a/u);
  assert.match(md, / {2}- b/u);
  assert.match(md, /- \[x\]/u);
  assert.match(md, /- \[ \]/u);
  assert.match(md, /```\nline\n```/u);
  assert.match(md, /\| A \| B \|/u);
  assert.match(md, /\[Go\]\(page\.html\)/u);
  assert.match(md, /!\[pic\]\(a\.png\)/u);
  assert.doesNotMatch(md, /alert|style/u);
});

test("obsidian keeps hierarchy, wikilinks, embeds, and duplicate titles", () => {
  const parsed = parseObsidianExport([
    { path: "Vault/.obsidian/app.json", text: "{}" },
    { path: "Vault/.trash/gone.md", text: "# gone" },
    {
      path: "Vault/Projects/Plan.md",
      text: "---\ntitle: Plan\n---\nSee [[Daily]] and [[Notes/Daily|other]].\n![[shot.png|300]]\n![[spec.pdf]]",
    },
    { path: "Vault/Daily.md", text: "# Home" },
    { path: "Vault/Notes/Daily.md", text: "# Nested" },
    { path: "Vault/shot.png", bytes: new Uint8Array([1, 2]) },
  ]);
  assert.equal(parsed.sourceId, "obsidian");
  assert.equal(parsed.workspaceName, "Vault");
  const titles = parsed.pages.filter((p) => p.sourceKind === "page").map((p) => p.title).sort();
  assert.deepEqual(titles, ["Daily", "Daily (2)", "Plan"]);
  const plan = parsed.pages.find((p) => p.title === "Plan");
  assert.ok(plan);
  assert.equal(plan.sourceKey, "obsidian:Vault/Projects/Plan.md");
  assert.match(plan.rawBody, /\[Daily\]\(Vault\/Daily\.md\)/u);
  assert.match(plan.rawBody, /\[other\]\(Vault\/Notes\/Daily\.md\)/u);
  assert.match(plan.rawBody, /!\[shot\.png\]\(Vault\/shot\.png\)/u);
  assert.match(plan.rawBody, /\[spec\.pdf\]\(spec\.pdf\)/u);
  assert.ok(parsed.pages.some((p) => p.sourceKind === "folder" && p.title === "Projects"));
  assert.ok(plan.aliasPaths.includes("vault/projects/plan.md"));
  assert.ok(parsed.assetPaths.includes("Vault/shot.png"));
  assert.equal(parsed.pages.some((p) => p.title === "gone"), false);
});

test("evernote restores checklists, duplicate titles, and md5-matched binaries", () => {
  const png = Uint8Array.from([137, 80, 78, 71]);
  const b64 = Buffer.from(png).toString("base64");
  const hash = createHash("md5").update(png).digest("hex");
  const xml = `<?xml version="1.0" encoding="UTF-8"?>
<en-export exported-from="Inbox">
<note><title>Shop</title>
<content><![CDATA[<en-note><en-todo checked="true"/>Milk<en-media hash="${hash}" type="image/png"/></en-note>]]></content>
<tag>home</tag>
<resource><data>${b64}</data><mime>image/png</mime><resource-attributes><file-name>pic.png</file-name></resource-attributes></resource>
</note>
<note><title>Shop</title><content><![CDATA[<en-note>Second</en-note>]]></content></note>
</en-export>`;
  const parsed = parseEvernoteExport([{ path: "notes.enex", text: xml }]);
  assert.equal(parsed.workspaceName, "Inbox");
  assert.deepEqual(parsed.pages.map((p) => p.title), ["Shop", "Shop (2)"]);
  const first = parsed.pages[0];
  assert.match(first.rawBody, /- \[x\] Milk/u);
  assert.match(first.rawBody, /Tags: home/u);
  assert.equal(first.sourceKey.startsWith("evernote:"), true);
  const bin = [...(parsed.extractedBinaries?.values() ?? [])][0];
  assert.ok(bin);
  assert.deepEqual([...bin], [...png]);
  assert.match(first.rawBody, /!\[pic\.png\]\(evernote\/Shop\/pic\.png\)/u);
});

test("docx xml and generic folder keep links, media, csv, and same titles", () => {
  const md = parseDocxXmlToMarkdown({
    documentXml: `<?xml version="1.0"?>
      <w:document><w:body>
        <w:p><w:pPr><w:pStyle w:val="Heading1"/></w:pPr><w:r><w:t>Doc</w:t></w:r></w:p>
        <w:p><w:hyperlink r:id="rId2"><w:r><w:t>Site</w:t></w:r></w:hyperlink></w:p>
        <w:p><w:r><w:drawing><a:blip r:embed="rId3"/></w:drawing></w:r><w:r><w:t> caption</w:t></w:r></w:p>
        <w:p><w:pPr><w:numPr><w:ilvl w:val="0"/></w:numPr></w:pPr><w:r><w:t>item</w:t></w:r></w:p>
        <w:tbl><w:tr><w:tc><w:p><w:r><w:t>A</w:t></w:r></w:p></w:tc><w:tc><w:p><w:r><w:t>B</w:t></w:r></w:p></w:tc></w:tr>
        <w:tr><w:tc><w:p><w:r><w:t>1</w:t></w:r></w:p></w:tc><w:tc><w:p><w:r><w:t>2</w:t></w:r></w:p></w:tc></w:tr></w:tbl>
      </w:body></w:document>`,
    relsXml: `<Relationships>
      <Relationship Id="rId2" Target="https://example.com"/>
      <Relationship Id="rId3" Target="media/pic.png"/>
    </Relationships>`,
    mediaPrefix: "word",
  });
  assert.match(md, /^# Doc/u);
  assert.match(md, /\[Site\]\(https:\/\/example\.com\)/u);
  assert.match(md, /!\[pic\.png\]\(word\/media\/pic\.png\)/u);
  assert.match(md, /- item/u);
  assert.match(md, /\| A \| B \|/u);

  const parsed = parseGenericDocsExport([
    { path: "notes/A.md", text: "See [[B]]" },
    { path: "notes/B.md", text: "---\ntitle: B\n---\nbody" },
    { path: "other/B.md", text: "second" },
    { path: "sheet.csv", text: "H1,H2\n1,2" },
    { path: "page.html", text: "<h1>Page</h1><p>Hi <b>there</b></p>" },
  ]);
  assert.equal(parsed.sourceId, "docs");
  const bPages = parsed.pages.filter((p) => p.title.startsWith("B"));
  assert.equal(bPages.length, 2);
  assert.match(parsed.pages.find((p) => p.exportPath === "notes/A.md").rawBody, /\[B\]\(notes\/B\.md|other\/B\.md\)/u);
  assert.match(parsed.pages.find((p) => p.exportPath === "sheet.csv").rawBody, /\| H1 \| H2 \|/u);
  assert.equal(parsed.pages.find((p) => p.exportPath === "page.html").title, "Page");
});
