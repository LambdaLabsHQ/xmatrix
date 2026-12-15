import type { Context, Hono } from "hono";
import { HUB_ROUTES } from "@xmatrix/protocol";
import { jsonErrors, requireAuth, requireHumanAuth } from "./index-shared";
import {
  discoverNotionWorkspace,
  importNotionPagesBatch,
  NotionMigrationError,
  prepareNotionMigration,
  syncNotionPagesBatch,
  uploadNotionMigrationMedia,
} from "./notion-migration";
import { MAX_NOTION_MIGRATION_MEDIA_BYTES } from "./notion-migration-media";
import { completeNotionImportOAuth, startNotionImportOAuth } from "./notion-migration-oauth";
import { readBoundedRequestBody } from "./request-body";
import { jsonBody, NO_STORE } from "./route-json";
import { authorityFailure } from "./run-principal";
import type { Env } from "./types";

function parseSharedWriteOptions(body: Record<string, unknown>) {
  return {
    parentPageId: typeof body.parentPageId === "string" && body.parentPageId.trim() ? body.parentPageId.trim() : null,
    accessMode: (body.accessMode === "restricted" ? "restricted" : "open") as "open" | "restricted",
    onDuplicate: (body.onDuplicate === "update" ? "update" : "skip") as "skip" | "update",
    plannedNewPages: typeof body.plannedNewPages === "number" ? body.plannedNewPages : undefined,
  };
}

function recordObjects(raw: unknown): Record<string, unknown>[] {
  return Array.isArray(raw)
    ? raw.filter((item): item is Record<string, unknown> => Boolean(item && typeof item === "object" && !Array.isArray(item)))
    : [];
}

export interface NotionMigrationRouteHandlers {
  readonly prepare?: typeof prepareNotionMigration;
  readonly discover?: typeof discoverNotionWorkspace;
  readonly syncPages?: typeof syncNotionPagesBatch;
  readonly importBatch?: typeof importNotionPagesBatch;
  readonly uploadMedia?: typeof uploadNotionMigrationMedia;
  readonly oauthStart?: typeof startNotionImportOAuth;
  readonly oauthComplete?: typeof completeNotionImportOAuth;
}

/**
 * Full-Space Notion migration routes (creating a new Space or merging into an existing Space).
 * All durable page writes go through `PostgresPageRepository.importNotionPages` and all media
 * blobs go through `RELAY_PAYLOAD_BUCKET` + `PostgresContentRepository`.
 */
export function registerNotionMigrationRoutes(
  app: Hono<{ Bindings: Env }>,
  handlers: NotionMigrationRouteHandlers = {},
): void {
  const prepare = handlers.prepare ?? prepareNotionMigration;
  const discover = handlers.discover ?? discoverNotionWorkspace;
  const syncPages = handlers.syncPages ?? syncNotionPagesBatch;
  const importBatch = handlers.importBatch ?? importNotionPagesBatch;
  const uploadMedia = handlers.uploadMedia ?? uploadNotionMigrationMedia;
  const oauthStart = handlers.oauthStart ?? startNotionImportOAuth;
  const oauthComplete = handlers.oauthComplete ?? completeNotionImportOAuth;
  const postAuthed = (
    path: string,
    handler: (c: Context<{ Bindings: Env }>, user: Awaited<ReturnType<typeof requireHumanAuth>>, body: Record<string, unknown>) => Promise<unknown>,
  ) => {
    app.post(path, async (c) => {
      try {
        const user = requireHumanAuth(await requireAuth(c.req.raw, c.env));
        const body = await jsonBody(c);
        return c.json(await handler(c, user, body), 200, NO_STORE);
      } catch (error) {
        return authorityFailure(c, error);
      }
    });
  };

  postAuthed(HUB_ROUTES.migrations_notion_oauth_start, (c, user, body) =>
    oauthStart(c.env, c.req.raw, user, {
      returnOrigin: typeof body.returnOrigin === "string" ? body.returnOrigin : undefined,
      returnPath: typeof body.returnPath === "string" ? body.returnPath : undefined,
      desktop: body.returnTo === "desktop",
    }),
  );

  postAuthed(HUB_ROUTES.migrations_notion_oauth_complete, (c, user, body) =>
    oauthComplete(c.env, c.req.raw, user, {
      state: typeof body.state === "string" ? body.state : undefined,
      code: typeof body.code === "string" ? body.code : undefined,
      error: typeof body.error === "string" ? body.error : undefined,
    }),
  );

  postAuthed(HUB_ROUTES.migrations_notion_prepare, (c, user, body) =>
    prepare(c.env, c.req.raw, user, {
      mode: body.mode === "existing_space" ? "existing_space" : body.mode === "new_space" ? "new_space" : ("" as never),
      spaceName: typeof body.spaceName === "string" ? body.spaceName : undefined,
      importKey: typeof body.importKey === "string" ? body.importKey : undefined,
      spaceId: typeof body.spaceId === "string" ? body.spaceId : undefined,
      parentPageId: typeof body.parentPageId === "string" && body.parentPageId.trim() ? body.parentPageId.trim() : null,
      plannedTotalPages: typeof body.plannedTotalPages === "number" ? body.plannedTotalPages : undefined,
      candidateSourceKeys: Array.isArray(body.candidateSourceKeys)
        ? body.candidateSourceKeys.filter((k): k is string => typeof k === "string")
        : undefined,
    }),
  );

  app.post(HUB_ROUTES.migrations_notion_discover, (c) =>
    jsonErrors(c, async () => {
      const user = requireHumanAuth(await requireAuth(c.req.raw, c.env));
      const body = await jsonBody(c);
      const result = await discover(c.env, user, {
        importSession: typeof body.importSession === "string" ? body.importSession : undefined,
        sourceSpaceId: typeof body.sourceSpaceId === "string" ? body.sourceSpaceId : undefined,
        notionToken: typeof body.notionToken === "string" ? body.notionToken : undefined,
        cursor: typeof body.cursor === "string" ? body.cursor : undefined,
      });
      return c.json(result, 200, NO_STORE);
    }),
  );

  postAuthed(HUB_ROUTES.migrations_notion_sync_pages, (c, user, body) => {
    const items = recordObjects(body.items).map((item) => ({
      notionId: typeof item.notionId === "string" ? item.notionId : "",
      kind: (item.kind === "database" ? "database" : "page") as "page" | "database",
      parentSourceKey: typeof item.parentSourceKey === "string" && item.parentSourceKey.trim()
        ? item.parentSourceKey.trim()
        : null,
      titleHint: typeof item.titleHint === "string" ? item.titleHint : undefined,
      ...(item.repairUnmodified === true ? { repairUnmodified: true } : {}),
    }));
    return syncPages(c.env, user, {
      targetSpaceId: typeof body.targetSpaceId === "string" ? body.targetSpaceId : "",
      importSession: typeof body.importSession === "string" ? body.importSession : undefined,
      sourceSpaceId: typeof body.sourceSpaceId === "string" ? body.sourceSpaceId : undefined,
      notionToken: typeof body.notionToken === "string" ? body.notionToken : undefined,
      ...parseSharedWriteOptions(body),
      knownNotionIds: Array.isArray(body.knownNotionIds)
        ? body.knownNotionIds.filter((id): id is string => typeof id === "string")
        : undefined,
      items,
    });
  });

  postAuthed(HUB_ROUTES.migrations_notion_import_batch, (c, user, body) => {
    const pages = recordObjects(body.pages).map((item) => ({
      sourceKey: typeof item.sourceKey === "string" ? item.sourceKey : "",
      parentSourceKey: typeof item.parentSourceKey === "string" && item.parentSourceKey.trim()
        ? item.parentSourceKey.trim()
        : null,
      title: typeof item.title === "string" ? item.title : "",
      body: typeof item.body === "string" ? item.body : "",
      ...(item.preserveExisting === true ? { preserveExisting: true } : {}),
      ...(item.repairUnmodified === true ? { repairUnmodified: true } : {}),
    }));
    return importBatch(c.env, user, {
      spaceId: typeof body.spaceId === "string" ? body.spaceId : "",
      ...parseSharedWriteOptions(body),
      pages,
    });
  });

  app.post(HUB_ROUTES.migrations_notion_media, async (c) => {
    try {
      const user = requireHumanAuth(await requireAuth(c.req.raw, c.env));
      const spaceId = c.req.query("spaceId") ?? c.req.header("x-xmatrix-space-id") ?? "";
      const sourceKey = c.req.query("sourceKey") ?? c.req.header("x-xmatrix-source-key") ?? "";
      const parentPageId = c.req.query("parentPageId") ?? c.req.header("x-xmatrix-parent-page-id") ?? null;
      const filename = c.req.query("filename") ?? c.req.header("x-xmatrix-filename") ?? "attachment";
      const mimeType = c.req.header("content-type")?.split(";", 1)[0]?.trim() ?? "application/octet-stream";

      const bounded = await readBoundedRequestBody(c.req.raw, MAX_NOTION_MIGRATION_MEDIA_BYTES);
      if (bounded === null) {
        throw new NotionMigrationError("request_too_large", 413, "Notion attachment exceeds 25 MiB limit");
      }
      const bytes = new Uint8Array(bounded);
      if (bytes.byteLength === 0) {
        throw new NotionMigrationError("invalid_request", 400, "Attachment body must not be empty");
      }

      const result = await uploadMedia(c.env, user, {
        spaceId,
        sourceKey,
        parentPageId: parentPageId?.trim() || null,
        filename,
        mimeType,
        bytes,
      });
      return c.json(result, 200, NO_STORE);
    } catch (error) {
      return authorityFailure(c, error);
    }
  });
}
