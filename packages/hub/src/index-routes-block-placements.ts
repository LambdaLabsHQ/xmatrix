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
  fanoutBlockPlacementChanged,
  fanoutBlockUpdatedToNonHomeContainers,
  syncHomePageSessionBlockShard,
} from "./block-placement-fanout";
import { channelMessageCommand } from "./channel-messages";
import { pageRepositoryOptions } from "./page-blocks-flag";
import { deliverPageEditToLinkedAgents } from "./page-change-delivery";
import { pageDatabaseOptions, recordMemoryCursorTrail, sessionCall, sessionPrincipal } from "./page-session-client";
import { requireAuth, requireHumanAuth } from "./index-shared";
import { createPostgresAuthorityDatabase } from "./postgres-authority-fleet";
import { authorityFailure, runPrincipalOf } from "./run-principal";
import { computeEditCursorSpan } from "@xmatrix/protocol";
import { scheduleAgentRunAttention } from "./runtime-transport/agent-attention";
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

async function resolvePlacementAuth(c: HubContext) {
  const authUser = await requireAuth(c.req.raw, c.env);
  const resolved = runPrincipalOf(authUser);
  const principal: BlockPlacementPrincipal = resolved.kind === "agent"
    ? {
        kind: "agent",
        id: resolved.id,
        ...(resolved.label ? { label: resolved.label } : {}),
        runProof: resolved.runProof,
      }
    : {
        kind: "user",
        id: resolved.id,
        ...(resolved.label ? { label: resolved.label } : {}),
      };
  return { authUser, principal, agentRun: authUser.agentRun };
}

async function resolvePlacementPrincipal(c: HubContext): Promise<BlockPlacementPrincipal> {
  return (await resolvePlacementAuth(c)).principal;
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

async function dispatchPlacementChangedFanout(
  c: HubContext,
  input: Parameters<typeof fanoutBlockPlacementChanged>[1],
): Promise<void> {
  const fanout = fanoutBlockPlacementChanged(c.env, input).catch(() => undefined);
  try {
    c.executionCtx.waitUntil(fanout);
  } catch {
    await fanout;
  }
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
    runPlacementRoute(c, async ({ spaceId, containerId, blockId, repo }) => {
      const { authUser, principal, agentRun } = await resolvePlacementAuth(c);
      const result = await repo.readContainerBlock({
        requestId: crypto.randomUUID(),
        spaceId,
        principal,
        containerId,
        blockId,
      });
      if (agentRun && (result.block.containerKind === "channel" || result.block.containerKind === "page")) {
        scheduleAgentRunAttention(c, agentRun, {
          containerKind: result.block.containerKind,
          containerId,
          blockId,
          verb: "reading",
          source: "explicit_read",
        });
        if (result.block.containerKind === "page") {
          const targetSlug = result.block.headingSlug?.trim() || "";
          const tasks: Promise<unknown>[] = [];
          if (c.env.RELAY_PAGE_SESSION) {
            tasks.push(sessionCall(c.env, spaceId, containerId, "/internal/view", {
              principal: sessionPrincipal(authUser),
              blockId: targetSlug,
            }));
          }
          if (agentRun.channelId) {
            tasks.push(recordMemoryCursorTrail(c.env, {
              requestId: crypto.randomUUID(),
              spaceId,
              conversationId: agentRun.channelId,
              principal: runPrincipalOf(authUser),
              entries: [{
                pageId: containerId,
                blockId: targetSlug || blockId,
                verb: "reading",
                scope: "block",
              }],
            }));
          }
          const combined = Promise.allSettled(tasks).then(() => undefined);
          try {
            c.executionCtx.waitUntil(combined);
          } catch {
            // Unit tests often invoke Hono routes without an executionCtx.
          }
        }
      }
      return result;
    }),
  );

  app.post(`${containersBase}/blocks/place`, (c) =>
    runPlacementRoute(
      c,
      async ({ spaceId, containerId, repo }) => {
        const body = await readJsonBody(c);
        const headingSlug = typeof body.headingSlug === "string" ? body.headingSlug : undefined;
        const { principal, agentRun } = await resolvePlacementAuth(c);
        const targetBlockId = optionalString(body.blockId) ?? "";
        const result = await repo.placeBlock({
          requestId: crypto.randomUUID(),
          spaceId,
          principal,
          blockId: targetBlockId,
          targetContainerId: containerId,
          ...parseAnchorOptions(body),
          ...(headingSlug !== undefined ? { headingSlug } : {}),
        });
        if (
          agentRun
          && targetBlockId
          && (result.placement.containerKind === "channel" || result.placement.containerKind === "page")
        ) {
          scheduleAgentRunAttention(c, agentRun, {
            containerKind: result.placement.containerKind,
            containerId,
            blockId: targetBlockId,
            verb: "editing",
            source: "explicit_write",
          });
        }
        await dispatchPlacementChangedFanout(c, {
          spaceId,
          containerId,
          containerKind: result.placement.containerKind,
          blockId: result.placement.blockId,
          homeContainerId: result.placement.homeContainerId,
          action: "placed",
          position: result.placement.position,
          parentBlockId: result.placement.parentBlockId,
          role: result.placement.role,
          localSequence: result.placement.localSequence,
          updatedAt: result.placement.updatedAt,
        });
        return result;
      },
      201,
    ),
  );

  app.post(`${containersBase}/blocks/:blockId/move`, (c) =>
    runPlacementRoute(c, async ({ spaceId, containerId, blockId, repo }) => {
      const body = await readJsonBody(c);
      const { principal, agentRun } = await resolvePlacementAuth(c);
      const result = await repo.movePlacedBlock({
        requestId: crypto.randomUUID(),
        spaceId,
        principal,
        containerId,
        blockId,
        ...parseAnchorOptions(body),
      });
      if (
        agentRun
        && (result.placement.containerKind === "channel" || result.placement.containerKind === "page")
      ) {
        scheduleAgentRunAttention(c, agentRun, {
          containerKind: result.placement.containerKind,
          containerId,
          blockId,
          verb: "editing",
          source: "explicit_write",
        });
      }
      await dispatchPlacementChangedFanout(c, {
        spaceId,
        containerId,
        containerKind: result.placement.containerKind,
        blockId: result.placement.blockId,
        homeContainerId: result.placement.homeContainerId,
        action: "moved",
        position: result.placement.position,
        parentBlockId: result.placement.parentBlockId,
        role: result.placement.role,
        localSequence: result.placement.localSequence,
        updatedAt: result.placement.updatedAt,
      });
      return result;
    }),
  );

  app.delete(`${containersBase}/blocks/:blockId`, (c) =>
    runPlacementRoute(c, async ({ spaceId, containerId, blockId, repo }) => {
      const result = await repo.unplaceBlock({
        requestId: crypto.randomUUID(),
        spaceId,
        principal: await resolvePlacementPrincipal(c),
        containerId,
        blockId,
      });
      await dispatchPlacementChangedFanout(c, {
        spaceId,
        containerId,
        containerKind: result.placement.containerKind,
        blockId: result.placement.blockId,
        homeContainerId: result.placement.homeContainerId,
        action: "removed",
        updatedAt: result.placement.updatedAt,
      });
      return result;
    }),
  );

  app.patch(`${containersBase}/blocks/:blockId`, (c) =>
    runPlacementRoute(c, async ({ spaceId, containerId, blockId, repo }) => {
      const body = await readJsonBody(c);
      const expectedVersion = optionalInt(body.expectedVersion);
      const sourceExecutionId = optionalString(body.sourceExecutionId);
      const { authUser, principal, agentRun } = await resolvePlacementAuth(c);
      const nextBody = typeof body.body === "string" ? body.body : "";
      const { block: existing } = await repo.readContainerBlock({
        requestId: crypto.randomUUID(),
        spaceId,
        principal,
        containerId,
        blockId,
      });
      if (existing.homeContainerKind === "channel") {
        // Single authoritative write boundary for Channel-home blocks: route through
        // `channelMessageCommand("edit-message")` so `payload_bundle_base64`,
        // `ChannelBlockSession` DO, non-home fanout, and live Channel broadcasts stay exact.
        const receipt = await channelMessageCommand(c.env, existing.homeContainerId, "edit-message", {
          commandId: `block-placement-edit:${crypto.randomUUID()}`,
          messageId: blockId,
          channelId: existing.homeContainerId,
          body: nextBody,
          ...(expectedVersion !== undefined ? { expectedEntityVersion: expectedVersion } : {}),
          ...(sourceExecutionId ? { sourceExecutionId } : {}),
          actorSnapshot: {
            kind: principal.kind,
            label: principal.label ?? principal.id,
            ...(agentRun ? { instanceId: agentRun.instanceId, agentId: principal.id } : { userId: principal.id }),
          },
          principal,
        });
        if (agentRun) {
          const editSpan = computeEditCursorSpan(existing.body, typeof receipt.body === "string" ? receipt.body : nextBody);
          scheduleAgentRunAttention(c, agentRun, {
            containerKind: "channel",
            containerId: existing.homeContainerId,
            blockId,
            charOffset: editSpan.charOffset,
            charEnd: editSpan.charEnd,
            verb: "editing",
            source: "explicit_write",
          });
        }
        const { block: refreshed } = await repo.readContainerBlock({
          requestId: crypto.randomUUID(),
          spaceId,
          principal,
          containerId,
          blockId,
        });
        return {
          kind: "edit" as const,
          blockId,
          homeContainerId: existing.homeContainerId,
          homeContainerKind: "channel" as const,
          entityVersion: typeof receipt.entityVersion === "number" ? receipt.entityVersion : refreshed.entityVersion,
          revision: typeof receipt.entityVersion === "number" ? receipt.entityVersion : refreshed.entityVersion,
          contentHash: refreshed.contentHash,
          body: typeof receipt.body === "string" ? receipt.body : nextBody,
          updatedAt: typeof receipt.editedAt === "string" ? receipt.editedAt : refreshed.updatedAt,
          nonHomeTargets: [],
        };
      }
      const result = await repo.editPlacedBlockContent({
        requestId: crypto.randomUUID(),
        spaceId,
        principal,
        containerId,
        blockId,
        body: nextBody,
        ...(expectedVersion !== undefined ? { expectedVersion } : {}),
        ...(sourceExecutionId ? { sourceExecutionId } : {}),
      });
      if (agentRun && (result.homeContainerKind === "channel" || result.homeContainerKind === "page")) {
        const editSpan = computeEditCursorSpan(existing.body, nextBody);
        scheduleAgentRunAttention(c, agentRun, {
          containerKind: result.homeContainerKind,
          containerId: result.homeContainerId,
          blockId: result.blockId,
          charOffset: editSpan.charOffset,
          charEnd: editSpan.charEnd,
          verb: "editing",
          source: "explicit_write",
        });
      }
      if (result.kind === "edit") {
        const tasks: Promise<unknown>[] = [];
        if (result.homeContainerKind === "page") {
          tasks.push((async () => {
            // Always synchronize the home PageSession: try incremental shard sync
            // when enabled, and fall back to `/internal/reload` whenever sharding
            // is off (default) or the shard sync returns `applied: false` (except
            // `session_inactive`, where no DO state exists).
            const shardOutcome = await syncHomePageSessionBlockShard(c.env, {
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
            });
            if (
              !shardOutcome.applied
              && shardOutcome.reason !== "session_inactive"
              && c.env.RELAY_PAGE_SESSION
            ) {
              await sessionCall(c.env, spaceId, result.homeContainerId, "/internal/reload", {
                principal: sessionPrincipal(authUser),
              }).catch(() => undefined);
            }
          })());
          if (principal.kind === "user" || principal.kind === "agent") {
            tasks.push((async () => {
              const pagesRepo = new PostgresPageRepository(
                createPostgresAuthorityDatabase(c.env, pageDatabaseOptions),
                pageRepositoryOptions(c.env),
              );
              const pageMeta = await pagesRepo.read({
                requestId: crypto.randomUUID(),
                spaceId,
                pageId: result.homeContainerId,
                principal: principal.kind === "agent"
                  ? { kind: "agent", id: principal.id, label: principal.label ?? principal.id, runProof: principal.runProof }
                  : { kind: "user", id: principal.id, label: principal.label ?? principal.id },
              }).then((r) => ({ title: r.page.title, restricted: r.page.accessMode === "restricted" })).catch(() => ({
                title: "Memory",
                restricted: false,
              }));
              await deliverPageEditToLinkedAgents(c.env, {
                spaceId,
                pageId: result.homeContainerId,
                pageTitle: pageMeta.title,
                restricted: pageMeta.restricted,
                revision: result.entityVersion,
                previousBody: result.previousBody ?? "",
                nextBody: result.body,
                principal: principal.kind === "agent"
                  ? {
                      kind: "agent",
                      id: principal.id,
                      label: principal.label ?? principal.id,
                      runProof: principal.runProof,
                      ...(agentRun?.ownerUserId ? { ownerUserId: agentRun.ownerUserId } : {}),
                      ...(agentRun?.channelId ? { conversationId: agentRun.channelId } : {}),
                    }
                  : {
                      kind: "user",
                      id: principal.id,
                      label: principal.label ?? principal.id,
                    },
                sourceConversationIds: [containerId],
                fromLiveSocket: false,
                updatedAt: result.updatedAt,
              });
            })());
          }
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
      const { previousBody: _previousBody, ...publicResult } = result;
      return publicResult;
    }),
  );

  app.post("/api/spaces/:spaceId/blocks/:blockId/transfer-home", (c) =>
    runPlacementRoute(c, async ({ spaceId, blockId, repo }) => {
      const body = await readJsonBody(c);
      const { authUser, principal } = await resolvePlacementAuth(c);
      const result = await repo.transferHome({
        requestId: crypto.randomUUID(),
        spaceId,
        principal,
        blockId,
        targetContainerId: optionalString(body.targetContainerId) ?? "",
        confirmExposureWidening: body.confirmExposureWidening === true,
        ...(typeof body.keepInOldHome === "boolean" ? { keepInOldHome: body.keepInOldHome } : {}),
        ...parseAnchorOptions(body),
      });
      if (result.transferred && result.placement) {
        const tasks: Promise<unknown>[] = [
          fanoutBlockPlacementChanged(c.env, {
            spaceId,
            containerId: result.newHomeContainerId,
            containerKind: result.newHomeContainerKind,
            blockId,
            homeContainerId: result.newHomeContainerId,
            homeContainerKind: result.newHomeContainerKind,
            action: "home_transferred",
            position: result.placement.position,
            parentBlockId: result.placement.parentBlockId,
            role: result.placement.role,
            localSequence: result.placement.localSequence,
            updatedAt: result.placement.updatedAt,
          }).catch(() => undefined),
          fanoutBlockPlacementChanged(c.env, {
            spaceId,
            containerId: result.oldHomeContainerId,
            containerKind: result.oldHomeContainerKind,
            blockId,
            homeContainerId: result.newHomeContainerId,
            homeContainerKind: result.newHomeContainerKind,
            action: "home_transferred",
            updatedAt: result.placement.updatedAt,
          }).catch(() => undefined),
        ];
        if (c.env.RELAY_PAGE_SESSION) {
          const reloadPrincipal = sessionPrincipal(authUser);
          if (result.newHomeContainerKind === "page") {
            tasks.push(
              sessionCall(c.env, spaceId, result.newHomeContainerId, "/internal/reload", {
                principal: reloadPrincipal,
              }).catch(() => undefined),
            );
          }
          if (result.oldHomeContainerKind === "page") {
            tasks.push(
              sessionCall(c.env, spaceId, result.oldHomeContainerId, "/internal/reload", {
                principal: reloadPrincipal,
              }).catch(() => undefined),
            );
          }
        }
        await Promise.allSettled(tasks);
      }
      return result;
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
