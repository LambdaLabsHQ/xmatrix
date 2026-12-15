import assert from "node:assert/strict";
import test from "node:test";
import { Hono } from "hono";
import { HUB_ROUTES } from "@xmatrix/protocol";
import { registerNotionMigrationRoutes } from "../src/index-routes-notion-migration.ts";

const TOKEN = "notion-routes-test-token";
const ENV = { XMATRIX_MOCK_AUTH_TOKEN: TOKEN, XMATRIX_MOCK_AUTH_USER_ID: "owner-1" };

test("Notion HTTP routes forward preserveExisting and repairUnmodified through /import-batch and /sync-pages", async () => {
  const capturedImportBatches = [];
  const capturedSyncCalls = [];
  const app = new Hono();
  registerNotionMigrationRoutes(app, {
    importBatch: async (_env, _user, input) => {
      capturedImportBatches.push(input);
      return { spaceId: input.spaceId, created: 0, updated: 1, skipped: 1, unchanged: 0, pages: [] };
    },
    syncPages: async (_env, _user, input) => {
      capturedSyncCalls.push(input);
      return {
        spaceId: input.targetSpaceId,
        created: 0,
        updated: 1,
        skipped: 0,
        unchanged: 0,
        pages: [],
        discoveredChildren: [],
        mediaUploaded: 0,
        warnings: [],
        failed: [],
      };
    },
  });

  const batchRes = await app.request(
    HUB_ROUTES.migrations_notion_import_batch,
    {
      method: "POST",
      headers: {
        authorization: `Bearer ${TOKEN}`,
        "content-type": "application/json",
      },
      body: JSON.stringify({
        spaceId: "space-1",
        onDuplicate: "skip",
        pages: [
          {
            sourceKey: "export:doc-a",
            parentSourceKey: null,
            title: "Doc A",
            body: "Repaired body",
            repairUnmodified: true,
          },
          {
            sourceKey: "export:doc-b",
            parentSourceKey: null,
            title: "Doc B",
            body: "Broken body",
            preserveExisting: true,
          },
          {
            sourceKey: "export:doc-c",
            parentSourceKey: null,
            title: "Doc C",
            body: "Normal body",
          },
        ],
      }),
    },
    ENV,
  );
  assert.equal(batchRes.status, 200);
  assert.equal(capturedImportBatches.length, 1);
  assert.equal(capturedImportBatches[0].pages[0].repairUnmodified, true);
  assert.equal(capturedImportBatches[0].pages[0].preserveExisting, undefined);
  assert.equal(capturedImportBatches[0].pages[1].preserveExisting, true);
  assert.equal(capturedImportBatches[0].pages[1].repairUnmodified, undefined);
  assert.equal(capturedImportBatches[0].pages[2].preserveExisting, undefined);
  assert.equal(capturedImportBatches[0].pages[2].repairUnmodified, undefined);

  const syncRes = await app.request(
    HUB_ROUTES.migrations_notion_sync_pages,
    {
      method: "POST",
      headers: {
        authorization: `Bearer ${TOKEN}`,
        "content-type": "application/json",
      },
      body: JSON.stringify({
        targetSpaceId: "space-1",
        importSession: "nis1.sealed-session",
        onDuplicate: "skip",
        items: [
          {
            notionId: "11111111-1111-1111-1111-111111111111",
            kind: "page",
            parentSourceKey: null,
            titleHint: "Page 1",
            repairUnmodified: true,
          },
          {
            notionId: "22222222-2222-2222-2222-222222222222",
            kind: "page",
            parentSourceKey: null,
            titleHint: "Page 2",
          },
        ],
      }),
    },
    ENV,
  );
  assert.equal(syncRes.status, 200);
  assert.equal(capturedSyncCalls.length, 1);
  assert.equal(capturedSyncCalls[0].importSession, "nis1.sealed-session");
  assert.equal(capturedSyncCalls[0].items[0].repairUnmodified, true);
  assert.equal(capturedSyncCalls[0].items[1].repairUnmodified, undefined);
});
