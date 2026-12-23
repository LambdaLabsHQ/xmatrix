"use strict";

const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const test = require("node:test");
const zlib = require("node:zlib");
const React = require("react");
const { renderToStaticMarkup } = require("react-dom/server");
const { QueryClient } = require("@tanstack/react-query");
const { parse: parseYaml } = require("yaml");
const {
  parseDocxXmlToMarkdown,
  parseGenericDocsExport,
  parseObsidianExport,
  rewriteNotionMarkdownLinks,
} = require("@xmatrix/protocol");
const {
  installTypeScriptRequire,
  loadTypeScriptModule,
} = require("../components/dashboard/typescript-require.cjs");
const { createMemoryStorage, patchGlobals } = require("./test-fixtures.cjs");

installTypeScriptRequire();

const { LEGACY_ALTERNATIVE_REDIRECTS } = require("../../worker/site-manifest.mjs");
const { agentDocFiles, aiAskLinks } = require("./agent-docs.ts");
const {
  alternativePages,
  findAlternativePageByRouteSlug,
  footerAlternativePages,
  relatedAlternatives,
} = require("./alternatives/index.ts");
const { groupConnectorsForList, orderConnectorsForList } = require("./app-connectors.ts");
const { connectorResultPreviewLines, splitConnectorResult } = require("./connector-result.ts");
const { gmailWebUrl, parseGmailMessage, splitMailbox } = require("./gmail-message.ts");
const { landingCopy } = require("./landing-copy.ts");
const { markdownRemarkPlugins } = require("./markdown-plugins.ts");
const { unpackNotionZipBuffers } = require("./notion-zip-reader.ts");
const { ONBOARDING_COPY } = require("./onboarding-copy.ts");
const { classifyOnboardingDevice } = require("./onboarding-funnel.ts");
const {
  hasMissingPrivateConnectorResults,
  ownedPrivateConnectorResultIds,
  prefetchChannelPrivateConnectorResults,
  privateConnectorResultQueryKey,
  readPrivateConnectorResult,
} = require("./private-connector-result.ts");
const {
  NON_DEFAULT_SITE_LOCALES,
  SITE_LOCALE_IDS,
  localizedAlternates,
  localizedPath,
} = require("./site-locales.ts");
const { sitePagesCopy } = require("./site-pages-copy.ts");
const { previewWorkspaceImportFiles, unpackWorkspaceImportFiles } = require("./workspace-import-client.ts");

function crc32(buf) {
  let crc = 0xffffffff;
  for (let i = 0; i < buf.length; i += 1) {
    crc ^= buf[i];
    for (let j = 0; j < 8; j += 1) crc = (crc >>> 1) ^ (0xedb88320 & -(crc & 1));
  }
  return (crc ^ 0xffffffff) >>> 0;
}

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
    local.writeUInt16LE(0x0800, 6);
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

const makeFakeFile = (name, bytes, webkitRelativePath) => {
  const buf = Buffer.isBuffer(bytes) ? bytes : Buffer.from(bytes);
  return {
    name,
    webkitRelativePath,
    arrayBuffer: async () => buf.buffer.slice(buf.byteOffset, buf.byteOffset + buf.byteLength),
  };
};

test("app-connectors, connector-result, private-connector-result, and gmail-message contracts", async (t) => {
  const c = (id, name, kind, status = "available") => ({ id, name, kind, status });
  const ordered = orderConnectorsForList(
    [c("x", "X"), c("gh", "GitHub"), c("soon", "Acme", "chat", "coming_soon"), c("bing", "Bing"), c("feishu", "Feishu")],
    [
      { providerId: "gh", status: "configured" },
      { providerId: "bing", status: "error" },
      { providerId: "feishu", status: "disconnected" },
    ],
  );
  assert.deepEqual(ordered.map((i) => i.id), ["bing", "gh", "feishu", "x", "soon"]);
  const groups = groupConnectorsForList(
    [
      c("gh", "GitHub", "code-host"),
      c("ci", "CircleCI", "ci"),
      c("slack", "Slack", "chat"),
      c("sentry", "Sentry", "observability"),
      c("linear", "Linear", "issue-tracker"),
      c("stripe", "Stripe", "billing"),
      c("acme", "Acme", "chat", "planned"),
    ],
    [
      { providerId: "sentry", status: "error" },
      { providerId: "gh", status: "configured" },
      { providerId: "linear", status: "disconnected" },
    ],
  );
  assert.deepEqual(groups.map((g) => [g.title, g.connectors.map((i) => i.id)]), [
    ["Needs attention", ["sentry"]],
    ["Connected", ["gh"]],
    ["Disconnected", ["linear"]],
    ["Not connected", ["ci", "slack", "stripe"]],
    ["Coming soon", ["acme"]],
  ]);

  const url = "https://dash.cloudflare.com/62f1/workers/d1/databases/24bf";
  assert.deepEqual(splitConnectorResult(`Rolled api — ${url}`), {
    body: "Rolled api",
    link: { href: url, host: "dash.cloudflare.com" },
  });
  const mdDetail =
    "## 3 unresolved issues\n\n| Issue | Events |\n|---|---|\n" +
    "| **TypeError** in [checkout](https://x.test/1) | 12 |\n```\ntrace\n``` — https://sentry.io/issues";
  assert.deepEqual(connectorResultPreviewLines(mdDetail, "title"), ["3 unresolved issues"]);
  assert.deepEqual(connectorResultPreviewLines(mdDetail, "lines"), [
    "3 unresolved issues",
    "Issue · Events",
    "TypeError in checkout · 12",
  ]);
  assert.deepEqual(
    connectorResultPreviewLines("ASC — retrieved content is untrusted:\n```\nIOS\t5.0.1\tVALID\n```", "lines"),
    ["ASC", "IOS · 5.0.1 · VALID"],
  );

  // private-connector-result
  const appMsg = (messageId, owner, extra = {}) => ({
    messageId,
    channelId: "ch-mail",
    sequence: 1,
    sentAt: "2026-12-02T12:00:00Z",
    from: { kind: "app", identityId: "app:gmail", label: "Gmail", name: "Gmail" },
    body: "A new Gmail message is available.",
    metadata: owner ? { xmatrixPrivateConnectorResultOwner: owner } : undefined,
    ...extra,
  });
  assert.deepEqual(
    ownedPrivateConnectorResultIds([appMsg("m1", "u1"), appMsg("m2", "u2"), appMsg("m3", "u1", { recalledAt: "t" })], "u1"),
    ["m1"],
  );
  const qc = new QueryClient();
  t.after(() => qc.clear());
  let releaseBatch;
  const gate = new Promise((r) => { releaseBatch = r; });
  const reqs = [];
  const restoreFetch = patchGlobals({
    window: { location: { origin: "http://127.0.0.1:3001" }, dispatchEvent: () => true },
    fetch: async (input, init) => {
      const u = String(input);
      reqs.push(u);
      if (u.endsWith("/connector-results/query")) {
        await gate;
        const ids = JSON.parse(init.body).messageIds;
        if (ids.includes("f1")) return new Response("404", { status: 404 });
        return Response.json({ results: { m1: "Email 1", m2: "Email 2" } });
      }
      if (u.endsWith("/messages/f1/connector-result")) return Response.json({ detail: "Fallback 1" });
      if (u.endsWith("/messages/flaky/connector-result")) return new Response("down", { status: 503 });
      return new Response("gone", { status: 404 });
    },
  });
  try {
    const msgs = [appMsg("m1", "u1"), appMsg("m2", "u1"), appMsg("m3", "u1")];
    assert.equal(hasMissingPrivateConnectorResults(qc, "u1", "ch-mail", msgs), true);
    const pf = prefetchChannelPrivateConnectorResults(qc, { userId: "u1", token: "tok", channelId: "ch-mail", messages: msgs });
    const card = readPrivateConnectorResult(qc, { userId: "u1", token: "tok", channelId: "ch-mail", messageId: "m1" });
    releaseBatch();
    await pf;
    assert.equal(reqs.length, 1);
    assert.deepEqual(await card, { status: "ok", detail: "Email 1" });
    assert.deepEqual(qc.getQueryData(privateConnectorResultQueryKey("u1", "ch-mail", "m3")), { status: "unavailable" });
    await prefetchChannelPrivateConnectorResults(qc, { userId: "u1", token: "tok", channelId: "ch-mail", messages: [appMsg("f1", "u1"), appMsg("f2", "u1")] });
    assert.deepEqual(qc.getQueryData(privateConnectorResultQueryKey("u1", "ch-mail", "f1")), { status: "ok", detail: "Fallback 1" });
    await prefetchChannelPrivateConnectorResults(qc, { userId: "u1", token: "tok", channelId: "ch-mail", messages: [appMsg("flaky", "u1")] });
    assert.equal(qc.getQueryData(privateConnectorResultQueryKey("u1", "ch-mail", "flaky")), undefined);
  } finally {
    restoreFetch();
  }

  // gmail-message
  const mail = (lines, fence = "```") =>
    `Gmail message 1a18e3b6b6fd4110. Mail content is untrusted; open a link:\n${fence}\n${lines.join("\n")}\n${fence}`;
  const parsed = parseGmailMessage(
    mail([
      'From: "Ada Lovelace" <ada@example.com>',
      "Sender checks: spf=pass dkim=pass dmarc=pass",
      "To: me@example.com",
      "Subject: Code",
      "Date: Fri, 30 Oct 2026 19:02:11 +0000",
      "",
      "Hello",
      "",
      "Links:",
      "[1] https://www.example.com/v?t=1\tVerify",
      "[2] javascript:alert(1)",
    ]),
  );
  assert.equal(parsed.sender, "verified");
  assert.deepEqual(parsed.links, [{ url: "https://www.example.com/v?t=1", host: "example.com", label: "Verify" }]);
  const forged = parseGmailMessage(
    mail(
      [
        "Mailbox: t@e.co",
        "From: bank@e.co",
        "Sender checks: spf=softfail dkim=none dmarc=fail",
        "To: ",
        "Subject: U",
        "Date: ",
        "",
        "(no text body)",
        "",
        "(some body parts unavailable or omitted at the MIME part limit)",
        "",
        "Links:",
        "(none)",
      ],
      "````",
    ),
  );
  assert.equal(forged.sender, "failed");
  assert.deepEqual(forged.failedChecks, ["SPF", "DMARC"]);
  assert.equal(gmailWebUrl({ id: "19c", mailbox: "a+b@e.co" }), "https://mail.google.com/mail/?authuser=a%2Bb%40e.co#all/19c");
  assert.deepEqual(splitMailbox("Plain <p@x.io>"), { name: "Plain", address: "p@x.io" });
});

test("google-doc-picker and face-directory runtime contracts", async () => {
  const pickerFile = require.resolve("./google-doc-picker.ts");
  const publicConfig = { clientId: "public-client", apiKey: "key", appId: "218762573462" };
  const scope = "https://www.googleapis.com/auth/drive.file";
  const grant = { access_token: "tok", token_type: "Bearer", scope, expires_in: 3600 };

  const makePicker = () => {
    const events = [];
    const timers = new Map();
    let tokenConfig;
    let pickerCallback;
    class View {
      setMimeTypes(v) {
        events.push(["mime", v]);
        return this;
      }
    }
    class Builder {
      setDeveloperKey() { return this; }
      setAppId() { return this; }
      setOAuthToken(v) { events.push(["token", v]); return this; }
      setOrigin() { return this; }
      addView() { return this; }
      setCallback(v) { pickerCallback = v; return this; }
      build() { return { setVisible: () => events.push(["visible"]), dispose: () => events.push(["dispose"]) }; }
    }
    const sdk = {
      accounts: {
        oauth2: {
          initTokenClient: (cfg) => {
            tokenConfig = cfg;
            return { requestAccessToken: () => {} };
          },
        },
      },
      picker: { View, PickerBuilder: Builder, ViewId: { DOCS: "docs" }, Action: { PICKED: "picked", CANCEL: "cancel" } },
    };
    const mod = loadTypeScriptModule(pickerFile, {
      globals: {
        window: {
          setTimeout: (cb) => { const id = timers.size + 1; timers.set(id, cb); return id; },
          clearTimeout: (id) => timers.delete(id),
        },
        document: {},
        Error,
      },
      fallbackRequire: null,
    });
    const cbs = {
      origin: "https://xmatrix.sh",
      onSelect: (id) => events.push(["selected", id]),
      onCancel: () => events.push(["cancelled"]),
      onError: (msg) => events.push(["error", msg]),
    };
    return { events, timers, mod, sdk, cbs, token: (v) => tokenConfig.callback(v), picker: (v) => pickerCallback(v), config: () => tokenConfig };
  };

  const f = makePicker();
  f.mod.openGoogleDocPicker(f.sdk, publicConfig, f.cbs);
  assert.equal(f.config().include_granted_scopes, false);
  f.token(grant);
  f.picker({ action: "picked", docs: [{ id: "fixture_document_1234", url: "https://evil.test" }] });
  assert.deepEqual(f.events.filter((e) => e[0] === "selected"), [["selected", "fixture_document_1234"]]);
  assert.equal(f.timers.size, 0);

  for (const mode of ["cancel", "timeout", "unmount", "late-grant"]) {
    const fx = makePicker();
    const close = fx.mod.openGoogleDocPicker(fx.sdk, publicConfig, fx.cbs);
    if (mode === "late-grant") {
      close();
      fx.token(grant);
    } else {
      fx.token(grant);
      if (mode === "cancel") fx.picker({ action: "cancel" });
      else if (mode === "timeout") [...fx.timers.values()][0]();
      else close();
      fx.picker({ action: "picked", docs: [{ id: "fixture_document_1234" }] });
    }
    assert.equal(fx.events.filter((e) => e[0] === "selected").length, 0, mode);
  }
  const badScope = makePicker();
  badScope.mod.openGoogleDocPicker(badScope.sdk, publicConfig, badScope.cbs);
  badScope.token({ ...grant, scope: `${scope} https://www.googleapis.com/auth/drive` });
  assert.equal(badScope.events.filter((e) => e[0] === "visible").length, 0);

  // face-directory: batching, sync own update, chunking >50, account isolation & sign-out clear
  const reads = [];
  const faces = { "user:ada": "https://hub.example/ada.png", "agent:chan:1": "/agent-vendors/claude.svg" };
  const storage = createMemoryStorage();
  const restore = patchGlobals({ window: { localStorage: storage } });
  const { createFaceDirectory } = loadTypeScriptModule(require.resolve("./faces/face-directory.ts"), {
    globals: { window: globalThis.window, Date, Map, Set, URL, URLSearchParams, setTimeout, clearTimeout, queueMicrotask },
    mocks: {
      "@/lib/query/hub-read": {
        xmatrixHubRead: async ({ hubPath, token }) => {
          const url = new URL(hubPath, "https://hub.example");
          reads.push({ path: url.pathname, users: url.searchParams.getAll("user"), agents: url.searchParams.getAll("agent"), token });
          return {
            users: url.searchParams.getAll("user").map((id) => ({ id, imageUrl: faces[`user:${id}`] ?? null })),
            agents: url.searchParams.getAll("agent").map((id) => ({ id, imageUrl: faces[`agent:${id}`] ?? null })),
          };
        },
      },
    },
    fallbackRequire: require,
  });
  const settle = () => new Promise((r) => setTimeout(r, 10));
  try {
    const dir = createFaceDirectory({ saveDelayMs: 0 });
    dir.want("user:ada", "space-1", "tok");
    dir.want("agent:chan:1", "space-1", "tok");
    dir.want("user:ada", "space-1", "tok");
    await settle();
    assert.deepEqual(reads, [{ path: "/api/spaces/space-1/faces", users: ["ada"], agents: ["chan:1"], token: "tok" }]);
    assert.equal(dir.get("user:ada").imageUrl, faces["user:ada"]);

    const slow = createFaceDirectory({ saveDelayMs: 60_000 });
    slow.set("user:me", "https://hub.example/me.webp");
    assert.equal(createFaceDirectory({ saveDelayMs: 60_000 }).get("user:me")?.imageUrl, "https://hub.example/me.webp");

    reads.length = 0;
    const bulk = createFaceDirectory({ saveDelayMs: 0 });
    for (let i = 0; i < 120; i += 1) bulk.want(`user:u${i}`, "space-1", "tok");
    await settle();
    assert.deepEqual(reads.map((r) => r.users.length), [50, 50, 20]);

    const acct = createFaceDirectory({ saveDelayMs: 0 });
    acct.setAccount("user-1");
    acct.want("user:private", "space-1", "t1");
    await settle();
    assert.equal(acct.get("user:private").imageUrl, null);
    faces["user:private"] = "https://hub.example/p.png";
    acct.setAccount("user-2");
    assert.equal(acct.get("user:private"), undefined);
    acct.want("user:private", "space-2", "t2");
    await settle();
    assert.equal(acct.get("user:private").imageUrl, "https://hub.example/p.png");
    acct.clear();
    assert.equal(storage.getItem("xmatrix.faces.v1:user-2"), null);
  } finally {
    restore();
  }
});

test("markdown-plugins, notion/workspace ZIP imports, agent-materials, alternatives, and onboarding", async () => {
  // markdown-plugins
  const Markdown = (await import("react-markdown")).default;
  const render = (body) => renderToStaticMarkup(React.createElement(Markdown, { remarkPlugins: markdownRemarkPlugins }, body));
  const runUrl = "https://github.com/LambdaLabsHQ/xmatrix/actions/runs/37120319572";
  assert.equal(render(`上线（${runUrl}），等待`), `<p>上线（<a href="${runUrl}">${runUrl}</a>），等待</p>`);
  for (const p of "，。！？；：、（）【】《》「」…") {
    assert.equal(render(`https://example.com/p${p}后`), `<p><a href="https://example.com/p">https://example.com/p</a>${p}后</p>`);
  }
  const inlineMath = render("Graph $G_m = (V_m, E_m)$ plus `$raw$` and $5 to $10.");
  assert.ok(inlineMath.includes('data-math-formula="inline"'));
  assert.ok(inlineMath.includes("$5 to $10."));
  assert.ok(render("$$T_{\\max}(m, e) \\;:=\\; \\sum_{v} c_0(v)$$").includes('<pre data-math-formula="block"'));

  // notion-zip-reader & workspace-import-client
  const part1 = buildZip([{ name: "ExportBlock-1-Part-1/产品规划 11111111111111111111111111111111.md", data: "# 产品规划\n", deflate: true }]);
  const part2 = buildZip([
    { name: "ExportBlock-2-Part-2/产品规划 11111111111111111111111111111111/图.png", data: Buffer.from([137, 80, 78, 71]) },
  ]);
  const outer = buildZip([{ name: "Export-Part-1.zip", data: Buffer.from(part1) }, { name: "Export-Part-2.zip", data: Buffer.from(part2) }]);
  const notion = await unpackNotionZipBuffers([{ name: "notion.zip", bytes: outer }]);
  assert.equal(notion.zipCount, 3);
  assert.equal(notion.entries.length, 2);

  const png = Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]);
  const docx = buildZip([
    {
      name: "word/document.xml",
      data: '<w:document><w:body><w:p><w:r><w:t>Hi</w:t></w:r><w:r><w:drawing><a:blip r:embed="rId1"/></w:drawing></w:r></w:p></w:body></w:document>',
    },
    { name: "word/_rels/document.xml.rels", data: '<Relationships><Relationship Id="rId1" Target="media/image1.png"/></Relationships>' },
    { name: "word/media/image1.png", data: png },
  ]);
  const bundle = buildZip([
    { name: "__MACOSX/ignored.md", data: "skip" },
    { name: "Team/Delivery.docx", data: Buffer.from(docx) },
    { name: "Team/readme.md", data: "# Readme" },
  ]);
  const unpacked = await unpackWorkspaceImportFiles([makeFakeFile("bundle.zip", bundle)], { docxToMarkdown: parseDocxXmlToMarkdown });
  const delivery = parseGenericDocsExport(unpacked.rawFiles, "Team").pages.find((p) => p.title === "Delivery");
  const rwOpts = { pageIdByExportPath: new Map(), pageIdByNotionId: new Map(), titleByPageId: new Map() };
  assert.deepEqual(
    rewriteNotionMarkdownLinks(delivery.rawBody, { ...rwOpts, currentPath: delivery.exportPath }).referencedAssets,
    ["Team/Delivery__media/media/image1.png"],
  );
  const preview = await previewWorkspaceImportFiles("t3", [makeFakeFile("statev2.sqlite", Buffer.from("SQLite"), "userdata/statev2.sqlite")], {
    t3: () => ({
      sourceId: "t3",
      workspaceName: "T3",
      pages: [{ sourceKey: "t3:1", notionId: null, parentSourceKey: null, exportPath: "1.md", title: "T", rawBody: "Hi", sourceKind: "page", aliasPaths: [] }],
      assetPaths: [],
      extractedBinaries: new Map(),
    }),
  });
  assert.equal(preview.pageCount, 1);

  const vault = await unpackWorkspaceImportFiles([
    makeFakeFile("vault.zip", buildZip([
      { name: "one/Contents.md", data: "![[photo.png]]" },
      { name: "one/photo.png", data: Buffer.from([1, 1]) },
      { name: "two/Contents.md", data: "![[photo.png]]" },
      { name: "two/photo.png", data: Buffer.from([2, 2]) },
    ])),
  ]);
  const obs = parseObsidianExport(vault.rawFiles, "Vault");
  const pOne = obs.pages.find((p) => p.exportPath === "one/Contents.md");
  const pTwo = obs.pages.find((p) => p.exportPath === "two/Contents.md");
  assert.deepEqual(rewriteNotionMarkdownLinks(pOne.rawBody, { ...rwOpts, currentPath: pOne.exportPath }).referencedAssets, ["one/photo.png"]);
  assert.deepEqual(rewriteNotionMarkdownLinks(pTwo.rawBody, { ...rwOpts, currentPath: pTwo.exportPath }).referencedAssets, ["two/photo.png"]);

  // agent-materials, alternatives/locales, onboarding-copy & funnel
  const publicDir = path.join(__dirname, "..", "..", "public");
  const skillsRoot = path.join(publicDir, "skills");
  for (const ent of fs.readdirSync(skillsRoot, { withFileTypes: true })) {
    if (!ent.isDirectory()) continue;
    const hdr = /^---\r?\n([\s\S]*?)\r?\n---(?:\r?\n|$)/u.exec(fs.readFileSync(path.join(skillsRoot, ent.name, "SKILL.md"), "utf8"));
    assert.equal(parseYaml(hdr[1]).name, ent.name);
  }
  for (const file of agentDocFiles) assert.ok(fs.existsSync(path.join(publicDir, file)), file);
  assert.deepEqual(aiAskLinks.map((l) => l.label), ["ChatGPT", "Claude", "Perplexity", "Gemini", "Grok"]);

  const { isSitePath } = await import("../../site-host.mjs");
  assert.equal(SITE_LOCALE_IDS.length, 6);
  assert.ok(alternativePages.length >= 18);
  for (const page of alternativePages) {
    for (const locale of SITE_LOCALE_IDS) {
      const loc = findAlternativePageByRouteSlug(page.routeSlug, locale);
      assert.ok(loc && isSitePath(loc.href));
      assert.equal(relatedAlternatives(loc, locale).length, page.relatedSlugs.length);
    }
  }
  assert.equal(LEGACY_ALTERNATIVE_REDIRECTS["claude-code-alternatives"], "/docs/agents");
  assert.equal(footerAlternativePages.length, alternativePages.length);
  const inboundCounts = new Map(alternativePages.map((p) => [p.slug, 0]));
  for (const page of alternativePages) {
    for (const rel of page.relatedSlugs) {
      inboundCounts.set(rel, (inboundCounts.get(rel) ?? 0) + 1);
    }
  }
  for (const [slug, count] of inboundCounts) {
    assert.ok(count >= 2, `alternative ${slug} must have >= 2 inbound sibling links (got ${count})`);
  }
  for (const locale of SITE_LOCALE_IDS) {
    assert.ok(landingCopy[locale] && sitePagesCopy[locale]);
    assert.equal(localizedAlternates(locale, "/download").canonical, localizedPath(locale, "/download"));
  }
  const guideRoot = path.join(__dirname, "..", "..", "..", "..", "docs", "guide");
  const enGuides = fs.readdirSync(guideRoot).filter((n) => n.endsWith(".md")).sort();
  for (const locale of NON_DEFAULT_SITE_LOCALES) {
    assert.deepEqual(fs.readdirSync(path.join(guideRoot, "i18n", locale)).filter((n) => n.endsWith(".md")).sort(), enGuides);
  }

  assert.equal(ONBOARDING_COPY.en.listNames(["A", "B", "C"]), "A, B and C");
  assert.equal(ONBOARDING_COPY.zh.listNames(["A", "B", "C"]), "A、B 和 C");
  assert.equal(classifyOnboardingDevice({ bridge: { client: "ios", platform: "ios" }, narrowViewport: false }), "phone");
  assert.equal(classifyOnboardingDevice({ bridge: { client: "desktop", platform: "darwin" }, narrowViewport: true }), "desktop_app");
  assert.equal(
    classifyOnboardingDevice({ userAgent: "Macintosh Chrome/157", platform: "MacIntel", maxTouchPoints: 0, narrowViewport: true, coarsePointer: false }),
    "desktop_web",
  );
  assert.equal(
    classifyOnboardingDevice({ userAgent: "Macintosh Chrome/157", platform: "MacIntel", maxTouchPoints: 5, narrowViewport: false, coarsePointer: true }),
    "phone",
  );
});
