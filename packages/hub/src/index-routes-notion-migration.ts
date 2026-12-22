import { HUB_ROUTES } from "@xmatrix/protocol";
import type { Hono } from "hono";
import type { AuthUser } from "./auth";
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
import { hubRouter, NO_STORE, plainObject, readJsonObject, stringList, trimmedString, type HubContext } from "./route-helpers";
import type { Env } from "./types";

const optStr = (value: unknown) => (typeof value === "string" ? value : undefined);
const reqStr = (value: unknown) => (typeof value === "string" ? value : "");
const nullableTrimmed = (value: unknown) => trimmedString(value) ?? null;

function parseSharedWriteOptions(body: Record<string, unknown>) {
  return {
    parentPageId: nullableTrimmed(body.parentPageId),
    accessMode: (body.accessMode === "restricted" ? "restricted" : "open") as "open" | "restricted",
    onDuplicate: (body.onDuplicate === "update" ? "update" : "skip") as "skip" | "update",
    plannedNewPages: typeof body.plannedNewPages === "number" ? body.plannedNewPages : undefined,
  };
}

function recordObjects(raw: unknown): Record<string, unknown>[] {
  return Array.isArray(raw) ? raw.map(plainObject).filter((item): item is Record<string, unknown> => Boolean(item)) : [];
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
  const r = hubRouter(app, { errors: "authority", headers: NO_STORE });
  const postAuthed = (
    path: string,
    handler: (c: HubContext, user: AuthUser, body: Record<string, unknown>) => Promise<unknown>,
  ) => r.post(path, { auth: "human" }, async ({ c, user }) => handler(c, user, await readJsonObject(c)));

  postAuthed(HUB_ROUTES.migrations_notion_oauth_start, (c, user, body) =>
    oauthStart(c.env, c.req.raw, user, {
      returnOrigin: optStr(body.returnOrigin), returnPath: optStr(body.returnPath), desktop: body.returnTo === "desktop",
    }));

  postAuthed(HUB_ROUTES.migrations_notion_oauth_complete, (c, user, body) =>
    oauthComplete(c.env, c.req.raw, user, {
      state: optStr(body.state), code: optStr(body.code), error: optStr(body.error),
    }));

  postAuthed(HUB_ROUTES.migrations_notion_prepare, (c, user, body) =>
    prepare(c.env, c.req.raw, user, {
      mode: body.mode === "existing_space" ? "existing_space" : body.mode === "new_space" ? "new_space" : ("" as never),
      spaceName: optStr(body.spaceName), importKey: optStr(body.importKey), spaceId: optStr(body.spaceId),
      parentPageId: nullableTrimmed(body.parentPageId),
      plannedTotalPages: typeof body.plannedTotalPages === "number" ? body.plannedTotalPages : undefined,
      candidateSourceKeys: Array.isArray(body.candidateSourceKeys) ? stringList(body.candidateSourceKeys) : undefined,
    }));

  r.post(HUB_ROUTES.migrations_notion_discover, { auth: "human", errors: "json" }, async ({ c, user }) => {
    const body = await readJsonObject(c);
    return discover(c.env, user, {
      importSession: optStr(body.importSession), sourceSpaceId: optStr(body.sourceSpaceId),
      notionToken: optStr(body.notionToken), cursor: optStr(body.cursor),
    });
  });

  postAuthed(HUB_ROUTES.migrations_notion_sync_pages, (c, user, body) =>
    syncPages(c.env, user, {
      targetSpaceId: reqStr(body.targetSpaceId), importSession: optStr(body.importSession),
      sourceSpaceId: optStr(body.sourceSpaceId), notionToken: optStr(body.notionToken),
      ...parseSharedWriteOptions(body),
      knownNotionIds: Array.isArray(body.knownNotionIds) ? stringList(body.knownNotionIds) : undefined,
      items: recordObjects(body.items).map((item) => ({
        notionId: reqStr(item.notionId),
        kind: (item.kind === "database" ? "database" : "page") as "page" | "database",
        parentSourceKey: nullableTrimmed(item.parentSourceKey),
        titleHint: optStr(item.titleHint),
        ...(item.repairUnmodified === true ? { repairUnmodified: true } : {}),
      })),
    }));

  postAuthed(HUB_ROUTES.migrations_notion_import_batch, (c, user, body) =>
    importBatch(c.env, user, {
      spaceId: reqStr(body.spaceId),
      ...parseSharedWriteOptions(body),
      pages: recordObjects(body.pages).map((item) => ({
        sourceKey: reqStr(item.sourceKey),
        parentSourceKey: nullableTrimmed(item.parentSourceKey),
        title: reqStr(item.title), body: reqStr(item.body),
        ...(item.preserveExisting === true ? { preserveExisting: true } : {}),
        ...(item.repairUnmodified === true ? { repairUnmodified: true } : {}),
      })),
    }));

  r.post(HUB_ROUTES.migrations_notion_media, { auth: "human" }, async ({ c, user }) => {
    const bounded = await readBoundedRequestBody(c.req.raw, MAX_NOTION_MIGRATION_MEDIA_BYTES);
    if (bounded === null) throw new NotionMigrationError("request_too_large", 413, "Notion attachment exceeds 25 MiB limit");
    const bytes = new Uint8Array(bounded);
    if (bytes.byteLength === 0) throw new NotionMigrationError("invalid_request", 400, "Attachment body must not be empty");
    const field = (query: string, header: string) => c.req.query(query) ?? c.req.header(header);
    return uploadMedia(c.env, user, {
      spaceId: field("spaceId", "x-xmatrix-space-id") ?? "",
      sourceKey: field("sourceKey", "x-xmatrix-source-key") ?? "",
      parentPageId: field("parentPageId", "x-xmatrix-parent-page-id")?.trim() || null,
      filename: field("filename", "x-xmatrix-filename") ?? "attachment",
      mimeType: c.req.header("content-type")?.split(";", 1)[0]?.trim() ?? "application/octet-stream",
      bytes,
    });
  });
}
