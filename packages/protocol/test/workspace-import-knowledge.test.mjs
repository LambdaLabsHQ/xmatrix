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
  assert.match(plan.rawBody, /\[Daily\]\(\.\.\/Daily\.md\)/u);
  assert.match(plan.rawBody, /\[other\]\(\.\.\/Notes\/Daily\.md\)/u);
  assert.match(plan.rawBody, /!\[shot\.png\]\(\.\.\/shot\.png\)/u);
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
  assert.match(first.rawBody, /!\[pic\.png\]\([0-9a-f]{12}\/pic\.png\)/u);
  assert.equal([...parsed.extractedBinaries.keys()][0]?.includes("Books/"), false);
});

test("outer folder links stay relative and evernote hashes do not collide", () => {
  const parsed = parseObsidianExport([
    { path: "Vault/Home.md", text: "[[研发/计划#周一|Roadmap]] ![[shot.png]] ![[spec.pdf]]" },
    { path: "Vault/研发/计划.md", text: "[[Home]]" },
    { path: "Vault/shot.png", bytes: new Uint8Array([1]) },
    { path: "Vault/spec.pdf", bytes: new Uint8Array([2]) },
  ]);
  const home = parsed.pages.find((page) => page.exportPath === "Vault/Home.md");
  assert.match(home.rawBody, /\[Roadmap\]\(研发\/计划\.md#周一\)/u);
  assert.match(home.rawBody, /!\[shot\.png\]\(shot\.png\)/u);
  assert.match(home.rawBody, /\[spec\.pdf\]\(spec\.pdf\)/u);
  assert.doesNotMatch(home.rawBody, /Vault\/Vault/u);
  const back = parsed.pages.find((page) => page.exportPath === "Vault/研发/计划.md");
  assert.match(back.rawBody, /\[Home\]\(\.\.\/Home\.md\)/u);
  const titled = parseObsidianExport([{ path: "Vault/Home.md", text: "---\ntitle: 首页\n---\n# Home\n\n正文" }]);
  const homePage = titled.pages.find((page) => page.exportPath === "Vault/Home.md");
  assert.equal(homePage.title, "首页");
  assert.match(homePage.rawBody, /^## Home\n\n正文/u);
  assert.doesNotMatch(homePage.rawBody, /^# Home/u);

  const pngA = Uint8Array.from([1, 2, 3]);
  const pngB = Uint8Array.from([4, 5, 6]);
  const note = (bytes) => `<note><title>Ideas</title><content><![CDATA[<en-note><en-media type="image/png" hash="${createHash("md5").update(bytes).digest("hex")}"/></en-note>]]></content><resource><data>${Buffer.from(bytes).toString("base64")}</data><mime>image/png</mime><resource-attributes><file-name>photo.png</file-name></resource-attributes></resource></note>`;
  const evernote = parseEvernoteExport([{ path: "Books/Journal.enex", text: `<en-export>${note(pngA)}${note(pngB)}</en-export>` }]);
  const hrefs = evernote.pages.map((page) => page.rawBody.match(/!\[[^\]]*\]\(([^)]+)\)/u)?.[1]);
  assert.equal(hrefs[0] === hrefs[1], false);
  assert.ok(hrefs.every((href) => href && !href.startsWith("Books/")));
  assert.equal(evernote.extractedBinaries.size, 2);
  assert.ok([...evernote.extractedBinaries.keys()].every((key) => key.startsWith("Books/") && !key.includes("Books/Books")));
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
  assert.match(md, /\| A \| B \|\n\| --- \| --- \|\n\| 1 \| 2 \|/u);
  const placed = parseDocxXmlToMarkdown({
    documentXml: `<w:document><w:body><w:p><w:r><w:drawing><a:blip r:embed="rId3"/></w:drawing></w:r></w:p></w:body></w:document>`,
    relsXml: `<Relationship Id="rId3" Target="media/pic.png"/>`,
    mediaPrefix: "word",
    pageDir: "Team",
    mediaPaths: new Set(["Team/Delivery__media/pic.png"]),
  });
  assert.match(placed, /!\[pic\.png\]\(Delivery__media\/pic\.png\)/u);
  assert.doesNotMatch(placed, /Team\/Team/u);

  const parsed = parseGenericDocsExport([
    { path: "notes/A.md", text: "See [[B]]" },
    { path: "notes/B.md", text: "---\ntitle: B\n---\nbody" },
    { path: "other/B.md", text: "second" },
    { path: "sheet.csv", text: "H1,H2\n\"Build, ship\",\"line1\nline2\"" },
    { path: "page.html", text: "<h1>Page</h1><p>Hi <b>there</b></p>" },
  ]);
  assert.equal(parsed.sourceId, "docs");
  const bPages = parsed.pages.filter((p) => p.title.startsWith("B"));
  assert.equal(bPages.length, 2);
  assert.match(parsed.pages.find((p) => p.exportPath === "notes/A.md").rawBody, /\[B\]\(B\.md\)/u);
  assert.match(parsed.pages.find((p) => p.exportPath === "sheet.csv").rawBody, /\| Build, ship \| line1<br>line2 \|/u);
  assert.equal(parsed.pages.find((p) => p.exportPath === "page.html").title, "Page");
});

test("workspace-import-knowledge avoids double-unescaping, strips nested/spaced script tags, and stays O(n) on adversarial inputs", () => {
  const md = htmlToMarkdown(
    `<scr<script>x</script>ipt>bad1</script ><style>s{}</style ><p>&amp;lt;b&amp;gt;literal&amp;lt;/b&amp;gt; and &lt;ok&gt;</p>`
    + `<table><tr><th>a\\|b</th></tr><tr><td>c|d</td></tr></table>`,
  );
  assert.doesNotMatch(md, /bad1/u);
  assert.doesNotMatch(md, /<script/iu);
  assert.match(md, /&lt;b&gt;literal&lt;\/b&gt; and <ok>/u);
  assert.match(md, /a\\\\\\\|b/u);

  const start = performance.now();
  const obsidian = parseObsidianExport([
    { path: "Vault/Adversarial.md", text: `${"[[".repeat(10_000)}\n${"!".repeat(1_000)}` },
  ]);
  assert.equal(obsidian.pages.length, 2);

  const enex = parseEvernoteExport([
    {
      path: "big.enex",
      text: `<en-export><note><title>${"<![CDATA[".repeat(5_000)}</title>${"<tag>".repeat(5_000)}${"<resource>".repeat(5_000)}</note></en-export>`,
    },
  ]);
  assert.equal(enex.pages.length, 1);

  const docs = parseGenericDocsExport([
    { path: "a.html", text: `<h1>${"<".repeat(10_000)}</h1>` },
    { path: "b.docx", text: `#\t${"\t".repeat(10_000)}\n${"![](".repeat(5_000)}` },
  ]);
  assert.equal(docs.pages.length, 2);
  assert.ok(performance.now() - start < 500, "workspace-import-knowledge must remain linear-time");
});
