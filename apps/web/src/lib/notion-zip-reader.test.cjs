const assert = require("node:assert/strict");
const test = require("node:test");
const zlib = require("node:zlib");
require("../components/dashboard/typescript-require.cjs").installTypeScriptRequire();
const { unpackNotionZipBuffers } = require("./notion-zip-reader.ts");
const { previewWorkspaceImportFiles, unpackWorkspaceImportFiles } = require("./workspace-import-client.ts");
const {
  parseDocxXmlToMarkdown,
  parseGenericDocsExport,
  rewriteNotionMarkdownLinks,
} = require("@xmatrix/protocol");

function crc32(buf) {
  let crc = 0xffffffff;
  for (let i = 0; i < buf.length; i++) {
    crc ^= buf[i];
    for (let j = 0; j < 8; j++) {
      crc = (crc >>> 1) ^ (0xedb88320 & -(crc & 1));
    }
  }
  return (crc ^ 0xffffffff) >>> 0;
}

/** Builds a valid ZIP archive buffer with UTF-8 filenames (method 0 stored or method 8 deflate). */
function buildZip(entries) {
  const localParts = [];
  const cdParts = [];
  let offset = 0;

  for (const entry of entries) {
    const nameBuf = Buffer.from(entry.name, "utf8");
    const rawBuf = Buffer.isBuffer(entry.data) ? entry.data : Buffer.from(entry.data, "utf8");
    const method = entry.deflate ? 8 : 0;
    const compBuf = entry.deflate ? zlib.deflateRawSync(rawBuf) : rawBuf;
    const crc = crc32(rawBuf);

    const local = Buffer.alloc(30);
    local.writeUInt32LE(0x04034b50, 0);
    local.writeUInt16LE(20, 4);
    local.writeUInt16LE(0x0800, 6); // UTF-8 flag
    local.writeUInt16LE(method, 8);
    local.writeUInt32LE(crc, 14);
    local.writeUInt32LE(compBuf.length, 18);
    local.writeUInt32LE(rawBuf.length, 22);
    local.writeUInt16LE(nameBuf.length, 26);
    localParts.push(local, nameBuf, compBuf);

    const cd = Buffer.alloc(46);
    cd.writeUInt32LE(0x02014b50, 0);
    cd.writeUInt16LE(20, 4);
    cd.writeUInt16LE(20, 6);
    cd.writeUInt16LE(0x0800, 8);
    cd.writeUInt16LE(method, 10);
    cd.writeUInt32LE(crc, 16);
    cd.writeUInt32LE(compBuf.length, 20);
    cd.writeUInt32LE(rawBuf.length, 24);
    cd.writeUInt16LE(nameBuf.length, 28);
    cd.writeUInt32LE(offset, 42);
    cdParts.push(cd, nameBuf);

    offset += local.length + nameBuf.length + compBuf.length;
  }

  const cdBuf = Buffer.concat(cdParts);
  const eocd = Buffer.alloc(22);
  eocd.writeUInt32LE(0x06054b50, 0);
  eocd.writeUInt16LE(entries.length, 8);
  eocd.writeUInt16LE(entries.length, 10);
  eocd.writeUInt32LE(cdBuf.length, 12);
  eocd.writeUInt32LE(offset, 16);

  return new Uint8Array(Buffer.concat([...localParts, cdBuf, eocd]));
}

test("unpackNotionZipBuffers extracts UTF-8 Chinese paths, deflate entries, and nested split Part ZIPs", async () => {
  const part1 = buildZip([
    {
      name: "ExportBlock-11111111-1111-1111-1111-111111111111-Part-1/产品规划 11111111111111111111111111111111.md",
      data: "# 产品规划\n\n第一部分内容\n",
      deflate: true,
    },
  ]);
  const part2 = buildZip([
    {
      name: "ExportBlock-22222222-2222-2222-2222-222222222222-Part-2/产品规划 11111111111111111111111111111111/子页面 22222222222222222222222222222222.md",
      data: "# 子页面\n\n![架构图](架构图.png)\n",
      deflate: true,
    },
    {
      name: "ExportBlock-22222222-2222-2222-2222-222222222222-Part-2/产品规划 11111111111111111111111111111111/架构图.png",
      data: Buffer.from([137, 80, 78, 71]),
      deflate: false,
    },
  ]);
  const outer = buildZip([
    { name: "Export-Part-1.zip", data: Buffer.from(part1), deflate: false },
    { name: "Export-Part-2.zip", data: Buffer.from(part2), deflate: false },
  ]);

  const unpacked = await unpackNotionZipBuffers([{ name: "notion-export.zip", bytes: outer }]);
  assert.equal(unpacked.zipCount, 3);
  assert.equal(unpacked.entries.length, 3);
  const paths = unpacked.entries.map((e) => e.path).sort();
  assert.deepEqual(paths, [
    "产品规划 11111111111111111111111111111111.md",
    "产品规划 11111111111111111111111111111111/子页面 22222222222222222222222222222222.md",
    "产品规划 11111111111111111111111111111111/架构图.png",
  ]);
  const png = unpacked.binaryByPath.get("产品规划 11111111111111111111111111111111/架构图.png");
  assert.deepEqual(png, new Uint8Array([137, 80, 78, 71]));
});

function makeFakeFile(name, bytes, webkitRelativePath) {
  const buf = Buffer.isBuffer(bytes) ? bytes : Buffer.from(bytes);
  return {
    name,
    webkitRelativePath,
    arrayBuffer: async () => buf.buffer.slice(buf.byteOffset, buf.byteOffset + buf.byteLength),
  };
}

test("unpackWorkspaceImportFiles unpacks .zip, .docx OOXML media, .sqlite binary passthrough, and folders", async () => {
  const pngBytes = Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]);
  const docxBytes = buildZip([
    {
      name: "word/document.xml",
      data: '<w:document><w:body><w:p><w:r><w:t>Hello</w:t></w:r><w:r><w:drawing><a:blip r:embed="rId1"/></w:drawing></w:r></w:p></w:body></w:document>',
    },
    {
      name: "word/_rels/document.xml.rels",
      data: '<Relationships><Relationship Id="rId1" Target="media/image1.png"/></Relationships>',
    },
    { name: "word/media/image1.png", data: pngBytes },
  ]);
  const sqliteHeader = Buffer.from("SQLite format 3\0mock-db");
  const outerZip = buildZip([
    { name: "__MACOSX/ignored.md", data: "skip me" },
    { name: "Team/Delivery.docx", data: Buffer.from(docxBytes) },
    { name: "Team/statev2.sqlite", data: sqliteHeader },
    { name: "Team/readme.md", data: "# Readme\n\nHi" },
  ]);

  const unpacked = await unpackWorkspaceImportFiles(
    [makeFakeFile("bundle.zip", outerZip)],
    { docxToMarkdown: parseDocxXmlToMarkdown },
  );

  const paths = unpacked.rawFiles.map((f) => f.path).sort();
  assert.deepEqual(paths, [
    "Team/Delivery.docx",
    "Team/Delivery__media/media/image1.png",
    "Team/readme.md",
    "Team/statev2.sqlite",
  ]);
  assert.deepEqual(unpacked.binaryByPath.get("Team/Delivery__media/media/image1.png"), new Uint8Array(pngBytes));
  assert.deepEqual(unpacked.binaryByPath.get("Team/statev2.sqlite"), new Uint8Array(sqliteHeader));

  // Verify end-to-end relative image resolution for nested Team/Delivery.docx!
  const parsedDocs = parseGenericDocsExport(unpacked.rawFiles, "Team");
  const deliveryPage = parsedDocs.pages.find((p) => p.title === "Delivery");
  assert.ok(deliveryPage, "Delivery page parsed");
  const rewritten = rewriteNotionMarkdownLinks(deliveryPage.rawBody, {
    currentPath: deliveryPage.exportPath,
    pageIdByExportPath: new Map(),
    pageIdByNotionId: new Map(),
    titleByPageId: new Map(),
  });
  assert.deepEqual(rewritten.referencedAssets, ["Team/Delivery__media/media/image1.png"]);

  const preview = await previewWorkspaceImportFiles(
    "t3",
    [makeFakeFile("statev2.sqlite", sqliteHeader, "userdata/statev2.sqlite")],
    {
      t3: (files, defaultWorkspaceName) => {
        assert.equal(defaultWorkspaceName, "userdata");
        assert.equal(files[0].path, "userdata/statev2.sqlite");
        assert.deepEqual(files[0].bytes, new Uint8Array(sqliteHeader));
        return {
          sourceId: "t3",
          workspaceName: "T3 Workspace",
          pages: [{
            sourceKey: "t3:thread-1",
            notionId: null,
            parentSourceKey: null,
            exportPath: "thread-1.md",
            title: "Thread 1",
            rawBody: "Hello from T3",
            sourceKind: "page",
            aliasPaths: [],
          }],
          assetPaths: ["t3-assets/a.png"],
          extractedBinaries: new Map([["t3-assets/a.png", new Uint8Array(pngBytes)]]),
        };
      },
    },
  );

  assert.equal(preview.workspaceName, "T3 Workspace");
  assert.equal(preview.pageCount, 1);
  assert.equal(preview.assetCount, 1);
  assert.deepEqual(preview.binaryByPath.get("t3-assets/a.png"), new Uint8Array(pngBytes));
});

test("unpackWorkspaceImportFiles avoids collisions for Delivery.docx + Delivery.md and multi-ZIP sibling files", async () => {
  const imgA = Buffer.from([137, 80, 78, 71, 1, 1, 1, 1]);
  const imgB = Buffer.from([137, 80, 78, 71, 2, 2, 2, 2]);
  const docxBytes = buildZip([
    {
      name: "word/document.xml",
      data: '<w:document><w:body><w:p><w:r><w:t>From Word</w:t></w:r></w:p></w:body></w:document>',
    },
  ]);

  // 1. Delivery.docx + Delivery.md selected together must produce 2 distinct sourceKeys & pages.
  const sameStem = await unpackWorkspaceImportFiles(
    [
      makeFakeFile("Delivery.docx", docxBytes),
      makeFakeFile("Delivery.md", "# Delivery MD\n\nSee [Word](Delivery.docx)"),
    ],
    { docxToMarkdown: parseDocxXmlToMarkdown },
  );
  const parsedSameStem = parseGenericDocsExport(sameStem.rawFiles, "Docs");
  const sourceKeys = parsedSameStem.pages.map((p) => p.sourceKey).sort();
  assert.deepEqual(sourceKeys, ["docs:Delivery.docx", "docs:Delivery.md"]);
  const wordPage = parsedSameStem.pages.find((p) => p.sourceKey === "docs:Delivery.docx");
  assert.ok(wordPage?.aliasPaths.includes("delivery.docx"));

  // 2. Two ZIPs with sibling README.md + photo.png must isolate by archive stem and keep both images.
  const zipA = buildZip([
    { name: "README.md", data: "# Alpha\n\n![A](photo.png)" },
    { name: "photo.png", data: imgA },
  ]);
  const zipB = buildZip([
    { name: "README.md", data: "# Beta\n\n![B](photo.png)" },
    { name: "photo.png", data: imgB },
  ]);
  const multiZip = await unpackWorkspaceImportFiles(
    [makeFakeFile("pack-a.zip", zipA), makeFakeFile("pack-b.zip", zipB)],
    { docxToMarkdown: parseDocxXmlToMarkdown },
  );
  assert.deepEqual(multiZip.binaryByPath.get("pack-a/photo.png"), new Uint8Array(imgA));
  assert.deepEqual(multiZip.binaryByPath.get("pack-b/photo.png"), new Uint8Array(imgB));

  const parsedMulti = parseGenericDocsExport(multiZip.rawFiles, "Packs");
  const readmes = parsedMulti.pages.filter((p) => p.exportPath.endsWith("README.md"));
  assert.equal(readmes.length, 2);
  assert.deepEqual(
    readmes.map((p) => p.sourceKey).sort(),
    ["docs:pack-a/README.md", "docs:pack-b/README.md"],
  );
  const rewrittenA = rewriteNotionMarkdownLinks(readmes.find((p) => p.sourceKey === "docs:pack-a/README.md").rawBody, {
    currentPath: "pack-a/README.md",
    pageIdByExportPath: new Map(),
    pageIdByNotionId: new Map(),
    titleByPageId: new Map(),
  });
  const rewrittenB = rewriteNotionMarkdownLinks(readmes.find((p) => p.sourceKey === "docs:pack-b/README.md").rawBody, {
    currentPath: "pack-b/README.md",
    pageIdByExportPath: new Map(),
    pageIdByNotionId: new Map(),
    titleByPageId: new Map(),
  });
  assert.deepEqual(rewrittenA.referencedAssets, ["pack-a/photo.png"]);
  assert.deepEqual(rewrittenB.referencedAssets, ["pack-b/photo.png"]);

  // 3. Single Obsidian vault with sibling directories containing same-named PNG/CSV/TXT attachments.
  const { parseObsidianExport } = require("@xmatrix/protocol");
  const vaultZip = buildZip([
    { name: "one/Contents.md", data: "# One\n\n![[photo.png]]\n\n![[data.csv]]\n\n[[Notes.txt]]" },
    { name: "one/photo.png", data: imgA },
    { name: "one/data.csv", data: "k,v\none,1\n" },
    { name: "one/Notes.txt", data: "Note one" },
    { name: "two/Contents.md", data: "# Two\n\n![[photo.png]]\n\n![[data.csv]]\n\n[[Notes.txt]]" },
    { name: "two/photo.png", data: imgB },
    { name: "two/data.csv", data: "k,v\ntwo,2\n" },
    { name: "two/Notes.txt", data: "Note two" },
  ]);
  const unpackedVault = await unpackWorkspaceImportFiles([makeFakeFile("vault.zip", vaultZip)]);
  assert.deepEqual(unpackedVault.binaryByPath.get("one/photo.png"), new Uint8Array(imgA));
  assert.deepEqual(unpackedVault.binaryByPath.get("two/photo.png"), new Uint8Array(imgB));
  assert.equal(new TextDecoder().decode(unpackedVault.binaryByPath.get("one/data.csv")), "k,v\none,1\n");
  assert.equal(new TextDecoder().decode(unpackedVault.binaryByPath.get("two/Notes.txt")), "Note two");

  const parsedVault = parseObsidianExport(unpackedVault.rawFiles, "Vault");
  const pageOne = parsedVault.pages.find((p) => p.exportPath === "one/Contents.md");
  const pageTwo = parsedVault.pages.find((p) => p.exportPath === "two/Contents.md");
  const rwOne = rewriteNotionMarkdownLinks(pageOne.rawBody, {
    currentPath: pageOne.exportPath,
    pageIdByExportPath: new Map(),
    pageIdByNotionId: new Map(),
    titleByPageId: new Map(),
  });
  const rwTwo = rewriteNotionMarkdownLinks(pageTwo.rawBody, {
    currentPath: pageTwo.exportPath,
    pageIdByExportPath: new Map(),
    pageIdByNotionId: new Map(),
    titleByPageId: new Map(),
  });
  assert.deepEqual(rwOne.referencedAssets.sort(), ["one/Notes.txt", "one/data.csv", "one/photo.png"]);
  assert.deepEqual(rwTwo.referencedAssets.sort(), ["two/Notes.txt", "two/data.csv", "two/photo.png"]);
});
