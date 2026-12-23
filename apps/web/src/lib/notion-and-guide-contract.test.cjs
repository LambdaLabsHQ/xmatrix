"use strict";

const assert = require("node:assert/strict");
const fs = require("node:fs");
const Module = require("node:module");
const test = require("node:test");
const { WEB_PROXY_ROUTES } = require("@xmatrix/protocol");
const { createMemoryStorage, jsonResponse, patchGlobals } = require("./test-fixtures.cjs");

require("../components/dashboard/typescript-require.cjs").installTypeScriptRequire();

const {
  clearPendingNotionImportSession,
  completeNotionImportOAuth,
  discoverAllNotionItems,
  readPendingNotionImportSession,
  runNotionApiMigration,
  runNotionExportMigration,
  savePendingNotionImportSession,
  startNotionImportOAuth,
} = require("./notion-migration-client.ts");

function loadGuideModule() {
  const prevResolve = Module._resolveFilename;
  const prevMd = Module._extensions[".md"];
  Module._resolveFilename = function resolveRawMd(request, parent, isMain, options) {
    const clean = typeof request === "string" && request.endsWith(".md?raw") ? request.slice(0, -4) : request;
    return prevResolve.call(this, clean, parent, isMain, options);
  };
  Module._extensions[".md"] = (mod, filename) => {
    mod.exports = fs.readFileSync(filename, "utf8");
  };
  try {
    return require("./docs/guide.ts");
  } finally {
    Module._resolveFilename = prevResolve;
    if (prevMd) Module._extensions[".md"] = prevMd;
    else delete Module._extensions[".md"];
  }
}

const guide = loadGuideModule();

function makeSpace(id = "space-1", name = "Wiki") {
  return { id, name, slug: "wiki", role: "owner", createdAt: "2026-01-01T00:00:00Z" };
}

function makePrepareResponse(overrides = {}) {
  return {
    space: makeSpace(),
    createdSpace: true,
    existingPageCount: 0,
    alreadyImportedCount: 0,
    maxPages: 500,
    parentPageId: null,
    parentDepth: 0,
    maxDepth: 2,
    ...overrides,
  };
}

function mockNotionFetch(t, handler) {
  const restore = patchGlobals({
    fetch: async (url, init) => {
      const urlStr = String(url);
      return handler(urlStr, init);
    },
  });
  t.after(restore);
  return restore;
}

test("notion-migration-client: session persistence, OAuth, and paginated discovery", async (t) => {
  const storage = createMemoryStorage();
  const restore = patchGlobals({ window: { localStorage: storage } });
  t.after(restore);

  assert.equal(readPendingNotionImportSession(null), null);
  savePendingNotionImportSession(null, { importSession: "s0", workspaceId: null, workspaceName: null });
  assert.equal(storage.length, 0);

  savePendingNotionImportSession("u1", { importSession: "sess-1", workspaceId: "ws-1", workspaceName: "Team" });
  const saved = readPendingNotionImportSession("u1");
  assert.equal(saved?.importSession, "sess-1");
  assert.equal(saved?.workspaceId, "ws-1");
  assert.equal(saved?.workspaceName, "Team");

  const key = Object.keys(storage.snapshot())[0];
  storage.setItem(key, JSON.stringify({ importSession: "sess-2", workspaceId: 123, savedAt: Date.now() }));
  const session2 = readPendingNotionImportSession("u1");
  assert.deepEqual({ ws: session2?.workspaceId, name: session2?.workspaceName }, { ws: null, name: null });

  // Expired, blank, and malformed sessions clear storage and return null.
  for (const raw of [
    JSON.stringify({ importSession: "old", savedAt: Date.now() - 3 * 60 * 60_000 }),
    JSON.stringify({ importSession: "   ", savedAt: Date.now() }),
    "{not-json",
  ]) {
    storage.setItem(key, raw);
    assert.equal(readPendingNotionImportSession("u1"), null);
    assert.equal(storage.getItem(key), "");
  }

  savePendingNotionImportSession("u1", { importSession: "sess-3", workspaceId: null, workspaceName: null });
  clearPendingNotionImportSession("u1");
  assert.equal(readPendingNotionImportSession("u1"), null);

  // OAuth start/complete and paginated discovery.
  const requests = [];
  let discoverCalls = 0;
  const restoreFetch = patchGlobals({
    fetch: async (url, init) => {
      const body = init?.body ? JSON.parse(String(init.body)) : undefined;
      requests.push({ url: String(url), method: init?.method, body });
      if (url === WEB_PROXY_ROUTES.migrations_notion_oauth_start) {
        return jsonResponse({ url: "https://notion.example/oauth" });
      }
      if (url === WEB_PROXY_ROUTES.migrations_notion_oauth_complete) {
        return jsonResponse({ importSession: "imp-1", workspaceId: "ws-9", workspaceName: "Docs" });
      }
      if (url === WEB_PROXY_ROUTES.migrations_notion_discover) {
        discoverCalls += 1;
        if (discoverCalls === 1) {
          return jsonResponse({
            workspaceName: "Acme",
            items: [{ id: "p1", kind: "page", title: "Home", parentId: null }],
            hasMore: true,
            nextCursor: "cur-1",
          });
        }
        return jsonResponse({
          workspaceName: "Ignored",
          items: [
            { id: "p1", kind: "page", title: "Dup", parentId: null },
            { id: "p2", kind: "database", title: "Tasks", parentId: "p1" },
          ],
          hasMore: true,
          nextCursor: "cur-1",
        });
      }
      return jsonResponse({ error: "unexpected" }, { status: 404 });
    },
  });
  t.after(restoreFetch);

  const started = await startNotionImportOAuth({
    token: "tok",
    returnOrigin: "https://xmatrix.page",
    returnPath: "/app/s1",
    returnTo: "desktop",
  });
  assert.equal(started.url, "https://notion.example/oauth");
  assert.equal(requests.at(-1).body.returnTo, "desktop");

  await startNotionImportOAuth({ token: "tok", returnOrigin: "https://xmatrix.page", returnPath: "/app" });
  assert.equal("returnTo" in requests.at(-1).body, false);

  const completed = await completeNotionImportOAuth({ token: "tok", state: "st-1", code: "c-1" });
  assert.equal(completed.importSession, "imp-1");
  await completeNotionImportOAuth({ token: "tok", state: "st-2", error: "access_denied" });
  assert.equal(requests.at(-1).body.error, "access_denied");

  const counts = [];
  const discovered = await discoverAllNotionItems({
    token: "tok",
    importSession: "imp-1",
    sourceSpaceId: "sp-src",
    notionToken: "nt-1",
    onPage: (n) => counts.push(n),
  });
  assert.equal(discovered.workspaceName, "Acme");
  assert.deepEqual(discovered.items.map((i) => i.id), ["p1", "p2"]);
  assert.deepEqual(counts, [1, 2]);

  const aborted = new AbortController();
  aborted.abort();
  await assert.rejects(
    () => discoverAllNotionItems({ token: "tok", signal: aborted.signal }),
    /Discovery cancelled/u,
  );
});

test("notion-migration-client: runNotionExportMigration handles media, CSV, cycles, batches, and errors", async (t) => {
  await assert.rejects(
    () =>
      runNotionExportMigration({
        token: "tok",
        sourceLabel: "Confluence",
        defaultWorkspaceName: "Empty",
        target: { mode: "new_space", importKey: "k0", accessMode: "private", onDuplicate: "update" },
        onProgress: () => {},
      }),
    /Confluence export/u,
  );

  const batches = [];
  const uploadedFiles = [];
  mockNotionFetch(t, async (urlStr, init) => {
    if (urlStr === WEB_PROXY_ROUTES.migrations_notion_prepare) {
      return jsonResponse(makePrepareResponse({ maxDepth: 2, alreadyImportedCount: 1, existingPageCount: 2 }));
    }
    if (urlStr.startsWith(WEB_PROXY_ROUTES.migrations_notion_media)) {
      const filename = new URL(urlStr, "https://x.test").searchParams.get("filename");
      uploadedFiles.push(filename);
      if (filename === "broken.pdf") {
        return jsonResponse({ error: "storage full" }, { status: 500 });
      }
      return jsonResponse({ url: `https://cdn.test/${filename}`, inlineImage: true });
    }
    if (urlStr === WEB_PROXY_ROUTES.migrations_notion_import_batch) {
      const payload = JSON.parse(String(init.body));
      batches.push(payload);
      if (batches.length === 2) {
        return jsonResponse({ error: "batch boom" }, { status: 500 });
      }
      return jsonResponse({ created: payload.pages.length, updated: 0, skipped: 0, unchanged: 0 });
    }
    return jsonResponse({ error: "not found" }, { status: 404 });
  });

  const longCsv = `Name,Owner\nRow One,Ada\n${"Row,Bot\n".repeat(505)}`;
  const hugeBody = "x".repeat(900_000);
  const parsed = {
    workspaceName: "Acme",
    pages: [
      {
        sourceKey: "root-a",
        parentSourceKey: null,
        title: "Root A",
        sourceKind: "page",
        notionId: "aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa",
        exportPath: "Root A.md",
        aliasPaths: ["Root A.md"],
        rawBody: `![ok](assets/pic.png) [bad](assets/broken.pdf) [db](Tasks.csv)\n${hugeBody}`,
      },
      {
        sourceKey: "db-1",
        parentSourceKey: "root-a",
        title: "Tasks",
        sourceKind: "database",
        notionId: null,
        exportPath: "Tasks.csv",
        aliasPaths: ["Tasks.csv"],
        rawBody: longCsv,
      },
      {
        sourceKey: "row-1",
        parentSourceKey: "db-1",
        title: "Row One",
        sourceKind: "database_row",
        notionId: null,
        exportPath: "Tasks/Row One.md",
        aliasPaths: ["Tasks/Row One.md"],
        rawBody: `Child row details\n${hugeBody}`,
      },
      {
        sourceKey: "deep-1",
        parentSourceKey: "row-1",
        title: "Deep Child",
        sourceKind: "page",
        notionId: null,
        exportPath: "Tasks/Row One/Deep.md",
        aliasPaths: ["Tasks/Row One/Deep.md"],
        rawBody: "Deep text",
      },
      {
        sourceKey: "cyc-1",
        parentSourceKey: "cyc-2",
        title: "Cycle 1",
        sourceKind: "page",
        notionId: null,
        exportPath: "Cycle 1.md",
        aliasPaths: ["Cycle 1.md"],
        rawBody: "C1",
      },
      {
        sourceKey: "cyc-2",
        parentSourceKey: "cyc-1",
        title: "Cycle 2",
        sourceKind: "page",
        notionId: null,
        exportPath: "Cycle 2.md",
        aliasPaths: ["Cycle 2.md"],
        rawBody: "C2",
      },
    ],
  };

  const progressPhases = [];
  const result = await runNotionExportMigration({
    token: "tok",
    parsed,
    unpacked: {
      entries: [],
      binaryByPath: new Map([["assets/pic.png", new Uint8Array([1, 2, 3])]]),
      warnings: ["Unpacked notice"],
      zipCount: 1,
    },
    binaryByPath: new Map([["assets/broken.pdf", new Uint8Array([4, 5])]]),
    warnings: ["Extra warning"],
    defaultWorkspaceName: "Acme",
    target: {
      mode: "new_space",
      spaceName: "Acme Wiki",
      importKey: "imp-key-1",
      wrapInRootTitle: "Notion Archive",
      accessMode: "space",
      onDuplicate: "update",
      repairSourceKeys: new Set(["deep-1"]),
    },
    onProgress: (p) => progressPhases.push(p.phase),
  });

  assert.equal(result.phase, "done");
  assert.equal(result.mediaUploaded, 1);
  assert.ok(uploadedFiles.includes("pic.png") && uploadedFiles.includes("broken.pdf"));
  assert.ok(batches.length >= 2);
  assert.ok(result.warnings.some((w) => /circular parent/u.test(w)));
  assert.ok(result.warnings.some((w) => /Flattened/u.test(w)));
  assert.ok(result.warnings.some((w) => /500 of/u.test(w)));
  assert.ok(result.failed.some((f) => f.sourceKey === "root-a"));
  assert.ok(progressPhases.includes("uploading_media") && progressPhases.includes("importing"));

  // Existing-space all-fail yields phase "error", and aborting throws "Migration cancelled".
  const restoreErr = patchGlobals({
    fetch: async (url) => {
      if (url === WEB_PROXY_ROUTES.migrations_notion_prepare) {
        return jsonResponse(makePrepareResponse({ createdSpace: false, parentPageId: "p-root" }));
      }
      return jsonResponse({ error: "denied" }, { status: 403 });
    },
  });
  try {
    const errRes = await runNotionExportMigration({
      token: "tok",
      unpacked: {
        entries: [{ path: "Solo.md", kind: "markdown", text: "# Solo\nBody" }],
        binaryByPath: new Map(),
        warnings: [],
        zipCount: 1,
      },
      defaultWorkspaceName: "Solo",
      target: {
        mode: "existing_space",
        spaceId: "space-1",
        parentPageId: "p-root",
        importKey: "k2",
        accessMode: "private",
        onDuplicate: "skip",
      },
      onProgress: () => {},
    });
    assert.equal(errRes.phase, "error");
    assert.equal(errRes.failed.length, 1);
  } finally {
    restoreErr();
  }
});

test("notion-migration-client: runNotionApiMigration traverses children, enforces ceiling, and aborts", async (t) => {
  let syncCalls = 0;
  let wrapperBatches = 0;
  mockNotionFetch(t, async (urlStr, init) => {
    if (urlStr === WEB_PROXY_ROUTES.migrations_notion_prepare) {
      return jsonResponse(makePrepareResponse({ createdSpace: false, parentPageId: "p-0", maxPages: 5 }));
    }
    if (urlStr === WEB_PROXY_ROUTES.migrations_notion_import_batch) {
      wrapperBatches += 1;
      return jsonResponse({ created: 1, updated: 0, skipped: 0, unchanged: 0 });
    }
    if (urlStr === WEB_PROXY_ROUTES.migrations_notion_sync_pages) {
      syncCalls += 1;
      const body = JSON.parse(String(init.body));
      if (syncCalls === 1) {
        return jsonResponse({
          created: body.items.length,
          updated: 1,
          skipped: 0,
          unchanged: 0,
          mediaUploaded: 2,
          warnings: ["Inline note"],
          failed: [{ notionId: "n2", title: "Item 2", error: "partial" }],
          discoveredChildren: [
            { id: "n1", kind: "page", title: "Dup", parentId: "n1" },
            { id: "n5", kind: "page", title: "Child 5", parentId: "n1" },
            { id: "n6", kind: "page", title: "Over Limit", parentId: "n1" },
          ],
        });
      }
      return jsonResponse({ error: "rate limit" }, { status: 429 });
    }
    return jsonResponse({ error: "unexpected" }, { status: 404 });
  });

  const initialItems = [
    { id: "n1", kind: "page", title: "Root 1", parentId: null },
    { id: "n2", kind: "page", title: "Item 2", parentId: "n1" },
    { id: "n3", kind: "database", title: "DB 3", parentId: "n1" },
    { id: "n4", kind: "page", title: "Item 4", parentId: null },
  ];
  const synced = await runNotionApiMigration({
    token: "tok",
    importSession: "imp-1",
    sourceSpaceId: "src-1",
    notionToken: "nt-1",
    initialItems,
    workspaceName: "Eng",
    target: {
      mode: "existing_space",
      spaceId: "space-1",
      parentPageId: "p-0",
      wrapInRootTitle: "Eng Import",
      importKey: "api-1",
      accessMode: "space",
      onDuplicate: "update",
      repairSourceKeys: new Set(["notion:n1"]),
    },
    onProgress: () => {},
  });

  assert.equal(wrapperBatches, 1);
  assert.equal(syncCalls, 2);
  assert.equal(synced.phase, "done");
  assert.equal(synced.discoveredViaTraversal, 1);
  assert.equal(synced.mediaUploaded, 2);
  assert.ok(synced.warnings.some((w) => /5-page ceiling/u.test(w)));
  assert.ok(synced.failed.some((f) => f.sourceKey === "notion:n2"));
  assert.ok(synced.failed.some((f) => f.sourceKey === "notion:n4"));

  const aborted = new AbortController();
  const restoreAbort = patchGlobals({
    fetch: async (url) => {
      if (url === WEB_PROXY_ROUTES.migrations_notion_prepare) {
        aborted.abort();
        return jsonResponse(makePrepareResponse());
      }
      return jsonResponse({});
    },
  });
  try {
    await assert.rejects(
      () =>
        runNotionApiMigration({
          token: "tok",
          initialItems: [{ id: "n1", kind: "page", title: "One", parentId: null }],
          workspaceName: null,
          target: { mode: "new_space", spaceName: "S", importKey: "k", accessMode: "private", onDuplicate: "skip" },
          onProgress: () => {},
          signal: aborted.signal,
        }),
      /Migration cancelled/u,
    );
  } finally {
    restoreAbort();
  }
});

test("docs/guide: parses all locales, caches pages, resolves slugs, metadata, and links", () => {
  for (const locale of ["en", "zh", "zh-tw", "ja", "ko", "es"]) {
    const pages = guide.guidePagesForLocale(locale);
    assert.equal(pages.length, 11);
    assert.equal(guide.guidePagesForLocale(locale), pages);
    const index = pages.find((p) => p.file === "index");
    assert.ok(index && index.title.length > 0 && index.searchTitle.length > 0 && index.description.length > 0);
    assert.equal(index.basePath, "/docs");
    assert.ok(index.body.length > 0);
  }

  assert.equal(guide.findGuidePage()?.file, "index");
  assert.equal(guide.findGuidePage([])?.file, "index");
  assert.equal(guide.findGuidePage(["index"]), undefined);
  assert.equal(guide.findGuidePage(["syntax"], "ja")?.file, "syntax");
  assert.equal(guide.findGuidePage(["syntax", "extra"]), undefined);
  assert.equal(guide.findGuidePage(["nonexistent"]), undefined);

  const metaEn = guide.guidePageMetadata(["concepts"], "en");
  assert.ok(metaEn.title && metaEn.description);
  const metaZh = guide.guidePageMetadata(undefined, "zh");
  assert.ok(metaZh.title);
  assert.deepEqual(guide.guidePageMetadata(["missing"], "en"), {});

  assert.equal(guide.guideLinkHref("syntax.md#mentions"), "/docs/syntax#mentions");
  assert.equal(guide.guideLinkHref("index.md"), "/docs");
  assert.equal(guide.guideLinkHref("index.md#start", "zh"), "/zh/docs#start");
  assert.equal(guide.guideLinkHref("agents.md", "es"), "/es/docs/agents");
  assert.equal(guide.guideLinkHref("/download", "ja"), "/ja/download");
  assert.equal(guide.guideLinkHref("https://xmatrix.page/support", "ko"), "/ko/support");
  assert.equal(guide.guideLinkHref("https://xmatrix.page", "zh-tw"), "/zh-tw");
  assert.equal(guide.guideLinkHref("/raft-alternatives", "zh"), "/zh/raft-alternatives");
  assert.equal(guide.guideLinkHref("/models/", "en"), "https://xmatrix.page/models/");
  assert.equal(guide.guideLinkHref("/models/", "zh"), "https://xmatrix.page/models/zh/");
  assert.equal(guide.guideLinkHref("/models/", "zh-tw"), "https://xmatrix.page/models/zh/");
  assert.equal(guide.guideLinkHref("https://xmatrix.page/app"), "https://xmatrix.page/app");
  assert.equal(guide.guideLinkHref("/app/space-1"), "/app/space-1");
});

test("docs/guide and landing-copy: every internal #fragment anchor resolves to a real heading and non-EN indexes avoid EN leakage", () => {
  const { pageHeadingSlug } = require("@xmatrix/protocol");
  const { landingCopy } = require("./landing-copy.ts");
  const locales = ["en", "zh", "zh-tw", "ja", "ko", "es"];

  function collectHeadingIds(markdown) {
    const ids = new Set();
    let inFence = false;
    for (const line of markdown.split(/\r?\n/u)) {
      if (/^(`{3,}|~{3,})/u.test(line.trim())) {
        inFence = !inFence;
        continue;
      }
      if (inFence) continue;
      const match = /^#{1,6}\s+(.+?)\s*$/u.exec(line);
      if (!match) continue;
      const plain = match[1]
        .replace(/`([^`]+)`/gu, "$1")
        .replace(/\*\*([^*]+)\*\*/gu, "$1")
        .replace(/\[([^\]]+)\]\([^)]+\)/gu, "$1");
      ids.add(pageHeadingSlug(plain));
    }
    return ids;
  }

  for (const locale of locales) {
    const pages = guide.guidePagesForLocale(locale);
    const headingsByFile = new Map(
      pages.map((p) => [`${p.file}.md`, collectHeadingIds(`# ${p.title}\n${p.body}`)]),
    );

    const indexPage = pages.find((p) => p.file === "index");
    assert.ok(indexPage.body.includes("(privacy.md)"), `${locale}/index.md must link to privacy.md`);
    for (const leaked of ["(https://xmatrix.page)", "(https://xmatrix.page/download)", "(https://xmatrix.page/support)"]) {
      assert.equal(indexPage.body.includes(leaked), false, `${locale}/index.md must not hardcode ${leaked}`);
    }

    for (const page of pages) {
      let inFence = false;
      for (const line of page.body.split(/\r?\n/u)) {
        if (/^(`{3,}|~{3,})/u.test(line.trim())) {
          inFence = !inFence;
          continue;
        }
        if (inFence) continue;
        for (const match of line.matchAll(/\[[^\]]+\]\(([^)\s]+)\)/gu)) {
          const href = match[1];
          if (/^(?:https?:|mailto:)/u.test(href)) continue;
          const hashIdx = href.indexOf("#");
          if (hashIdx === -1) continue;
          const targetFile = hashIdx === 0 ? `${page.file}.md` : href.slice(0, hashIdx);
          const fragment = decodeURIComponent(href.slice(hashIdx + 1));
          const targetIds = headingsByFile.get(targetFile);
          assert.ok(
            targetIds?.has(fragment),
            `Broken doc fragment in ${locale}/${page.file}.md: ${href} (resolved target ${targetFile}#${fragment})`,
          );
        }
      }
    }

    // Verify localized landing-copy doc links with fragments also resolve to real headings.
    const prefix = locale === "en" ? "/docs/" : `/${locale}/docs/`;
    for (const href of [landingCopy[locale].agents.refusedLink.href, landingCopy[locale].pricing.xCreditsLink.href]) {
      assert.ok(href.startsWith(prefix), `${locale} landing doc link must stay in locale: ${href}`);
      const [pathPart, rawFragment] = href.slice(prefix.length).split("#");
      assert.ok(rawFragment, `${locale} landing doc link expected fragment: ${href}`);
      const targetIds = headingsByFile.get(`${pathPart}.md`);
      assert.ok(
        targetIds?.has(decodeURIComponent(rawFragment)),
        `Broken landing-copy fragment for ${locale}: ${href}`,
      );
    }
  }
});

test("SEO internal linking chrome: visible breadcrumbs, nofollow app links, and localized public-page BrandMark", () => {
  const React = require("react");
  const { renderToStaticMarkup } = require("react-dom/server");
  const { GuideDocument } = require("../components/docs/guide-document.tsx");
  const { AlternativeDetailPage } = require("../components/alternatives/alternative-page.tsx");
  const { DownloadPageView } = require("../components/landing/download-page-view.tsx");
  const { SupportPageView } = require("../components/support/support-page.tsx");
  const { LegalDocument } = require("../components/legal/legal-document.tsx");
  const { Footer } = require("../components/landing/footer.tsx");
  const { Navbar } = require("../components/shared/navbar.tsx");
  const { Pricing } = require("../components/landing/pricing.tsx");
  const { findAlternativePageByRouteSlug } = require("./alternatives/index.ts");

  const docsHtml = renderToStaticMarkup(
    React.createElement(GuideDocument, { page: guide.findGuidePage(["project-wiki"], "zh"), locale: "zh" }),
  );
  assert.match(docsHtml, /<nav aria-label="Breadcrumb"/u);
  assert.match(docsHtml, /"@type":"BreadcrumbList"/u);
  assert.match(docsHtml, /href="https:\/\/xmatrix\.page\/app" rel="nofollow"/u);

  const altHtml = renderToStaticMarkup(
    React.createElement(AlternativeDetailPage, { page: findAlternativePageByRouteSlug("seedmux-alternatives", "en"), locale: "en" }),
  );
  assert.match(altHtml, /<nav aria-label="Breadcrumb"/u);
  assert.match(altHtml, /href="\/docs\/agents"/u);
  assert.match(altHtml, /href="\/docs\/pages"/u);
  assert.match(altHtml, /href="\/login" rel="nofollow"/u);

  const dlHtml = renderToStaticMarkup(React.createElement(DownloadPageView, { locale: "ja" }));
  assert.match(dlHtml, /<nav aria-label="Breadcrumb"/u);
  assert.match(dlHtml, /"@type":"BreadcrumbList"/u);
  assert.match(dlHtml, /href="\/ja\/docs"/u);
  assert.match(dlHtml, /href="\/ja\/support"/u);
  assert.match(dlHtml, /href="\/releases\?component=desktop&amp;channel=stable" rel="nofollow"/u);

  const supHtml = renderToStaticMarkup(React.createElement(SupportPageView, { locale: "es" }));
  assert.match(supHtml, /<nav aria-label="Breadcrumb"/u);
  assert.match(supHtml, /"@type":"BreadcrumbList"/u);
  assert.match(supHtml, /href="\/es\/docs\/agents"/u);
  assert.match(supHtml, /href="\/es\/docs\/privacy"/u);
  assert.match(supHtml, /href="\/es\/download"/u);

  const legalHtml = renderToStaticMarkup(
    React.createElement(LegalDocument, { title: "Privacy Policy", description: "Desc", href: "/privacy" }, "Body"),
  );
  assert.match(legalHtml, /<nav aria-label="Breadcrumb"/u);
  assert.match(legalHtml, /"@type":"BreadcrumbList"/u);

  const footerHtml = renderToStaticMarkup(React.createElement(Footer, { locale: "en" }));
  assert.match(footerHtml, /href="\/seedmux-alternatives"[^>]*>Seedmux Alternatives</u);
  assert.match(footerHtml, /href="\/everos-alternatives"[^>]*>EverOS Alternatives</u);
  assert.match(footerHtml, /href="\/app" rel="nofollow"/u);
  assert.match(footerHtml, /href="\/login" rel="nofollow"/u);
  assert.match(footerHtml, /href="\/console" rel="nofollow"/u);

  const navHtml = renderToStaticMarkup(React.createElement(Navbar, { locale: "en" }));
  assert.match(navHtml, /href="\/app" rel="nofollow"/u);

  const pricingHtml = renderToStaticMarkup(React.createElement(Pricing, { locale: "en" }));
  assert.match(pricingHtml, /href="\/login" rel="nofollow"/u);
  assert.match(pricingHtml, /href="\/login\?next=%2Fbilling" rel="nofollow"/u);

  const { PublicPageDocument } = require("../app/(en)/p/[spaceId]/[pageId]/public-page-view.tsx");
  const basePublicPage = {
    spaceId: "sp-1",
    spaceName: "Demo",
    pageId: "pg-1",
    publicId: "abc123def456",
    publicSlug: "demo",
    title: "中文页面",
    body: "# 中文页面\n\n这是一段用于验证中文品牌链接的正文内容。",
    updatedAt: "2026-12-20T00:00:00.000Z",
    authors: [],
    children: [],
    openToJoin: false,
  };
  const zhPublicHtml = renderToStaticMarkup(
    React.createElement(PublicPageDocument, { page: basePublicPage, present: [], live: null }),
  );
  assert.match(zhPublicHtml, /class="[^"]*public-page-brand[^"]*"[^>]*href="https:\/\/xmatrix\.page\/zh"|href="https:\/\/xmatrix\.page\/zh"[^>]*class="[^"]*public-page-brand[^"]*"/u);
  const enPublicHtml = renderToStaticMarkup(
    React.createElement(PublicPageDocument, {
      page: { ...basePublicPage, title: "English page", body: "# English page\n\nEnglish body text." },
      present: [],
      live: null,
    }),
  );
  assert.match(enPublicHtml, /class="[^"]*public-page-brand[^"]*"[^>]*href="https:\/\/xmatrix\.page\/"|href="https:\/\/xmatrix\.page\/"[^>]*class="[^"]*public-page-brand[^"]*"/u);
});
