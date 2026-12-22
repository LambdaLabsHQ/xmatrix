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
  assert.equal(guide.guideLinkHref("https://xmatrix.page/app"), "https://xmatrix.page/app");
  assert.equal(guide.guideLinkHref("/app/space-1"), "/app/space-1");
});
