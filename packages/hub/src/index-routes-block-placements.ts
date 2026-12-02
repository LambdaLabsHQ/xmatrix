import {
  BlockPlacementError,
  PostgresPageRepository,
  type BlockPlacementPrincipal,
} from "@xmatrix/db";
import type { ContainerBlockRole } from "@xmatrix/protocol";
import type { Context, Hono } from "hono";
import { isBlockPlacementsEnabled } from "./block-placements-flag";
import {
  createBlockPlacementRepository,
  fanoutBlockUpdatedToNonHomeContainers,
  syncHomePageSessionBlockShard,
} from "./block-placement-fanout";
import { pageRepositoryOptions } from "./page-blocks-flag";
import { pageDatabaseOptions } from "./index-routes-pages";
import { requireAuth, requireHumanAuth } from "./index-shared";
import { createPostgresAuthorityDatabase } from "./postgres-authority-fleet";
import { authorityFailure, requestPrincipal } from "./run-principal";
import type { Env } from "./types";

/**
 * Phase 4 HTTP routes for cross-container block placement (`place`, `unplace`,
 * `move`, `transfer_home`, joint-permission reads/search, and content edits).
 *
 * Gated per Space by `isBlockPlacementsEnabled(env, spaceId)` (default OFF;
 * allowlist via `BLOCK_PLACEMENTS_SPACE_IDS`).
 */

const NO_STORE = { "cache-control": "no-store" } as const;

type HubContext = Context<{ Bindings: Env }>;

async function readJsonBody(c: HubContext): Promise<Record<string, unknown>> {
  const raw = await c.req.json().catch(() => null);
  return raw && typeof raw === "object" && !Array.isArray(raw)
    ? (raw as Record<string, unknown>)
    : {};
}

function optionalString(value: unknown): string | undefined {
  return typeof value === "string" && value.trim().length > 0 ? value.trim() : undefined;
}

function optionalRole(value: unknown): ContainerBlockRole | undefined {
  if (value === "body" || value === "stream" || value === "pinned") return value;
  return undefined;
}

function optionalInt(value: unknown): number | undefined {
  const parsed = typeof value === "number" ? value : typeof value === "string" ? Number.parseInt(value, 10) : Number.NaN;
  return Number.isSafeInteger(parsed) && parsed >= 1 ? parsed : undefined;
}

async function resolvePlacementPrincipal(c: HubContext): Promise<BlockPlacementPrincipal> {
  const resolved = await requestPrincipal(c);
  if (resolved.kind === "agent") {
    return {
      kind: "agent",
      id: resolved.id,
      ...(resolved.label ? { label: resolved.label } : {}),
      runProof: resolved.runProof,
    };
  }
  return {
    kind: "user",
    id: resolved.id,
    ...(resolved.label ? { label: resolved.label } : {}),
  };
}

function parseAnchorOptions(body: Record<string, unknown>): {
  afterBlockId?: string;
  underBlockId?: string;
  role?: ContainerBlockRole;
} {
  const afterBlockId = optionalString(body.afterBlockId);
  const underBlockId = optionalString(body.underBlockId);
  return {
    ...(afterBlockId ? { afterBlockId } : {}),
    ...(underBlockId ? { underBlockId } : {}),
    ...(body.role !== undefined ? { role: optionalRole(body.role) ?? (body.role as ContainerBlockRole) } : {}),
  };
}

async function runPlacementRoute<T>(
  c: HubContext,
  operation: (ctx: {
    spaceId: string;
    containerId: string;
    blockId: string;
    repo: ReturnType<typeof createBlockPlacementRepository>;
  }) => Promise<T>,
  status: 200 | 201 = 200,
): Promise<Response> {
  const spaceId = c.req.param("spaceId") ?? "";
  if (!isBlockPlacementsEnabled(c.env, spaceId)) {
    return c.json(
      {
        error: "Cross-container block placements are not enabled for this Space",
        code: "block_placements_disabled",
      },
      404,
      NO_STORE,
    );
  }
  try {
    const data = await operation({
      spaceId,
      containerId: c.req.param("containerId") ?? c.req.param("pageId") ?? "",
      blockId: c.req.param("blockId") ?? "",
      repo: createBlockPlacementRepository(c.env),
    });
    return c.json(data, status, NO_STORE);
  } catch (error) {
    return authorityFailure(
      c,
      error,
      error instanceof BlockPlacementError ? error.detail : undefined,
    );
  }
}

export function registerBlockPlacementRoutes(app: Hono<{ Bindings: Env }>): void {
  const containersBase = "/api/spaces/:spaceId/containers/:containerId";

  app.get(`${containersBase}/blocks`, (c) =>
    runPlacementRoute(c, async ({ spaceId, containerId, repo }) => {
      const limit = optionalInt(c.req.query("limit"));
      return repo.listContainerBlocks({
        requestId: crypto.randomUUID(),
        spaceId,
        principal: await resolvePlacementPrincipal(c),
        containerId,
        order: c.req.query("order") === "sequence" ? "sequence" : "position",
        ...(limit !== undefined ? { limit } : {}),
      });
    }),
  );

  app.get(`${containersBase}/blocks/search`, (c) =>
    runPlacementRoute(c, async ({ spaceId, containerId, repo }) => {
      const limit = optionalInt(c.req.query("limit"));
      return repo.searchContainerBlocks({
        requestId: crypto.randomUUID(),
        spaceId,
        principal: await resolvePlacementPrincipal(c),
        containerId,
        query: c.req.query("q") ?? "",
        ...(limit !== undefined ? { limit } : {}),
      });
    }),
  );

  app.get(`${containersBase}/block-events`, (c) =>
    runPlacementRoute(c, async ({ spaceId, containerId, repo }) => {
      const filterBlockId = optionalString(c.req.query("blockId"));
      const limit = optionalInt(c.req.query("limit"));
      return repo.listContainerBlockEvents({
        requestId: crypto.randomUUID(),
        spaceId,
        principal: await resolvePlacementPrincipal(c),
        containerId,
        ...(filterBlockId ? { blockId: filterBlockId } : {}),
        ...(limit !== undefined ? { limit } : {}),
      });
    }),
  );

  app.get(`${containersBase}/blocks/:blockId`, (c) =>
    runPlacementRoute(c, async ({ spaceId, containerId, blockId, repo }) =>
      repo.readContainerBlock({
        requestId: crypto.randomUUID(),
        spaceId,
        principal: await resolvePlacementPrincipal(c),
        containerId,
        blockId,
      }),
    ),
  );

  app.post(`${containersBase}/blocks/place`, (c) =>
    runPlacementRoute(
      c,
      async ({ spaceId, containerId, repo }) => {
        const body = await readJsonBody(c);
        const headingSlug = typeof body.headingSlug === "string" ? body.headingSlug : undefined;
        return repo.placeBlock({
          requestId: crypto.randomUUID(),
          spaceId,
          principal: await resolvePlacementPrincipal(c),
          blockId: optionalString(body.blockId) ?? "",
          targetContainerId: containerId,
          ...parseAnchorOptions(body),
          ...(headingSlug !== undefined ? { headingSlug } : {}),
        });
      },
      201,
    ),
  );

  app.post(`${containersBase}/blocks/:blockId/move`, (c) =>
    runPlacementRoute(c, async ({ spaceId, containerId, blockId, repo }) => {
      const body = await readJsonBody(c);
      return repo.movePlacedBlock({
        requestId: crypto.randomUUID(),
        spaceId,
        principal: await resolvePlacementPrincipal(c),
        containerId,
        blockId,
        ...parseAnchorOptions(body),
      });
    }),
  );

  app.delete(`${containersBase}/blocks/:blockId`, (c) =>
    runPlacementRoute(c, async ({ spaceId, containerId, blockId, repo }) =>
      repo.unplaceBlock({
        requestId: crypto.randomUUID(),
        spaceId,
        principal: await resolvePlacementPrincipal(c),
        containerId,
        blockId,
      }),
    ),
  );

  app.patch(`${containersBase}/blocks/:blockId`, (c) =>
    runPlacementRoute(c, async ({ spaceId, containerId, blockId, repo }) => {
      const body = await readJsonBody(c);
      const expectedVersion = optionalInt(body.expectedVersion);
      const sourceExecutionId = optionalString(body.sourceExecutionId);
      const principal = await resolvePlacementPrincipal(c);
      const result = await repo.editPlacedBlockContent({
        requestId: crypto.randomUUID(),
        spaceId,
        principal,
        containerId,
        blockId,
        body: typeof body.body === "string" ? body.body : "",
        ...(expectedVersion !== undefined ? { expectedVersion } : {}),
        ...(sourceExecutionId ? { sourceExecutionId } : {}),
      });
      if (result.kind === "edit") {
        const tasks: Promise<unknown>[] = [];
        if (result.homeContainerKind === "page") {
          tasks.push(
            syncHomePageSessionBlockShard(c.env, {
              spaceId,
              pageId: result.homeContainerId,
              blockId: result.blockId,
              entityVersion: result.entityVersion,
              contentHash: result.contentHash,
              body: result.body,
              authorLabel:
                principal.kind === "user" || principal.kind === "agent"
                  ? (principal.label ?? principal.id)
                  : "external",
            }),
          );
        }
        if (result.nonHomeTargets.length > 0) {
          tasks.push(
            fanoutBlockUpdatedToNonHomeContainers(c.env, {
              spaceId,
              blockId: result.blockId,
              entityVersion: result.entityVersion,
              contentHash: result.contentHash,
              body: result.body,
              updatedAt: result.updatedAt,
            }),
          );
        }
        if (tasks.length > 0) {
          await Promise.allSettled(tasks);
        }
      }
      return result;
    }),
  );

  app.post("/api/spaces/:spaceId/blocks/:blockId/transfer-home", (c) =>
    runPlacementRoute(c, async ({ spaceId, blockId, repo }) => {
      const body = await readJsonBody(c);
      return repo.transferHome({
        requestId: crypto.randomUUID(),
        spaceId,
        principal: await resolvePlacementPrincipal(c),
        blockId,
        targetContainerId: optionalString(body.targetContainerId) ?? "",
        confirmExposureWidening: body.confirmExposureWidening === true,
        ...(typeof body.keepInOldHome === "boolean" ? { keepInOldHome: body.keepInOldHome } : {}),
        ...parseAnchorOptions(body),
      });
    }),
  );

  app.get("/api/public/spaces/:spaceId/pages/:pageId/blocks", (c) =>
    runPlacementRoute(c, ({ spaceId, containerId, repo }) =>
      repo.listContainerBlocks({
        requestId: crypto.randomUUID(),
        spaceId,
        principal: { kind: "public" },
        containerId,
      }),
    ),
  );

  app.get("/api/spaces/:spaceId/pages/:pageId/reader/blocks", (c) =>
    runPlacementRoute(c, async ({ spaceId, containerId, repo }) => {
      const authUser = requireHumanAuth(await requireAuth(c.req.raw, c.env));
      const pagesRepo = new PostgresPageRepository(
        createPostgresAuthorityDatabase(c.env, pageDatabaseOptions),
        pageRepositoryOptions(c.env),
      );
      const { audience } = await pagesRepo.sharedRead({
        requestId: crypto.randomUUID(),
        spaceId,
        pageId: containerId,
        userId: authUser.id,
        email: authUser.email,
        record: false,
      });
      const readerPrincipal: BlockPlacementPrincipal = audience === "member"
        ? { kind: "user", id: authUser.id }
        : audience === "guest"
          ? { kind: "guest", userId: authUser.id, email: authUser.email }
          : { kind: "public" };
      return repo.listContainerBlocks({
        requestId: crypto.randomUUID(),
        spaceId,
        principal: readerPrincipal,
        containerId,
      });
    }),
  );
}
