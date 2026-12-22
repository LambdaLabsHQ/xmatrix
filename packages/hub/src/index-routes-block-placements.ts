import { BlockPlacementError, PostgresPageRepository, type BlockPlacementPrincipal } from "@xmatrix/db";
import { computeEditCursorSpan, type ContainerBlockRole } from "@xmatrix/protocol";
import type { Hono } from "hono";
import type { AuthUser } from "./auth";
import {
  createBlockPlacementRepository,
  fanoutBlockPlacementChanged,
  fanoutBlockUpdatedToNonHomeContainers,
  syncHomePageSessionBlockShard,
} from "./block-placement-fanout";
import { isBlockPlacementsEnabled } from "./block-placements-flag";
import { channelMessageCommand } from "./channel-messages";
import { requireAuth, requireHumanAuth } from "./index-shared";
import { pageRepositoryOptions } from "./page-blocks-flag";
import { deliverPageEditToLinkedAgents } from "./page-change-delivery";
import { pageDatabaseOptions, recordMemoryCursorTrail, sessionCall, sessionPrincipal } from "./page-session-client";
import { createPostgresAuthorityDatabase } from "./postgres-authority-fleet";
import {
  NO_STORE,
  optionalPositiveInt,
  readJsonObject,
  trimmedString,
  waitUntilOrAwait,
  waitUntilSafe,
  type HubContext,
} from "./route-helpers";
import { authorityFailure, runPrincipalOf } from "./run-principal";
import { scheduleAgentRunAttention } from "./runtime-transport/agent-attention";
import type { Env } from "./types";

function optionalRole(value: unknown): ContainerBlockRole | undefined {
  return value === "body" || value === "stream" || value === "pinned" ? value : undefined;
}

function toPlacementPrincipal(authUser: AuthUser) {
  const resolved = runPrincipalOf(authUser);
  return resolved.kind === "agent"
    ? { kind: "agent" as const, id: resolved.id, ...(resolved.label ? { label: resolved.label } : {}), runProof: resolved.runProof }
    : { kind: "user" as const, id: resolved.id, ...(resolved.label ? { label: resolved.label } : {}) };
}
type AuthPlacementPrincipal = ReturnType<typeof toPlacementPrincipal>;

function parseAnchorOptions(body: Record<string, unknown>): {
  afterBlockId?: string;
  underBlockId?: string;
  role?: ContainerBlockRole;
} {
  const afterBlockId = trimmedString(body.afterBlockId);
  const underBlockId = trimmedString(body.underBlockId);
  return {
    ...(afterBlockId ? { afterBlockId } : {}),
    ...(underBlockId ? { underBlockId } : {}),
    ...(body.role !== undefined ? { role: optionalRole(body.role) ?? (body.role as ContainerBlockRole) } : {}),
  };
}

function pagesRepoOf(env: Env) {
  return new PostgresPageRepository(createPostgresAuthorityDatabase(env, pageDatabaseOptions), pageRepositoryOptions(env));
}

function reloadPageSession(env: Env, spaceId: string, pageId: string, authUser: AuthUser) {
  return sessionCall(env, spaceId, pageId, "/internal/reload", { principal: sessionPrincipal(authUser) })
    .catch(() => undefined);
}

function dispatchPlacementChangedFanout(c: HubContext, input: Parameters<typeof fanoutBlockPlacementChanged>[1]) {
  return waitUntilOrAwait(c, fanoutBlockPlacementChanged(c.env, input).catch(() => undefined));
}

function notifyPlacementAttention(
  c: HubContext,
  agentRun: AuthUser["agentRun"],
  containerKind: string,
  containerId: string,
  blockId: string,
  verb: "reading" | "editing",
  span?: { charOffset: number; charEnd: number },
) {
  if (!agentRun || !blockId || (containerKind !== "channel" && containerKind !== "page")) return;
  scheduleAgentRunAttention(c, agentRun, {
    containerKind,
    containerId,
    blockId,
    verb,
    source: verb === "reading" ? "explicit_read" : "explicit_write",
    ...span,
  });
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
      { error: "Cross-container block placements are not enabled for this Space", code: "block_placements_disabled" },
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
    return authorityFailure(c, error, error instanceof BlockPlacementError ? error.detail : undefined);
  }
}

function runAuthPlacementRoute<T>(
  c: HubContext,
  operation: (ctx: {
    spaceId: string;
    containerId: string;
    blockId: string;
    repo: ReturnType<typeof createBlockPlacementRepository>;
    authUser: AuthUser;
    principal: AuthPlacementPrincipal;
    agentRun: AuthUser["agentRun"];
    req: { requestId: string; spaceId: string; principal: AuthPlacementPrincipal; containerId: string };
    blockReq: { requestId: string; spaceId: string; principal: AuthPlacementPrincipal; containerId: string; blockId: string };
  }) => Promise<T>,
  status: 200 | 201 = 200,
) {
  return runPlacementRoute(c, async (ctx) => {
    const authUser = await requireAuth(c.req.raw, c.env);
    const principal = toPlacementPrincipal(authUser);
    const req = { requestId: crypto.randomUUID(), spaceId: ctx.spaceId, principal, containerId: ctx.containerId };
    return operation({
      ...ctx, authUser, principal, agentRun: authUser.agentRun, req,
      blockReq: { ...req, blockId: ctx.blockId },
    });
  }, status);
}

export function registerBlockPlacementRoutes(app: Hono<{ Bindings: Env }>): void {
  const containersBase = "/api/spaces/:spaceId/containers/:containerId";

  app.get(`${containersBase}/blocks`, (c) =>
    runAuthPlacementRoute(c, ({ repo, req }) => {
      const limit = optionalPositiveInt(c.req.query("limit"));
      return repo.listContainerBlocks({
        ...req, order: c.req.query("order") === "sequence" ? "sequence" : "position", ...(limit !== undefined ? { limit } : {}),
      });
    }),
  );

  app.get(`${containersBase}/blocks/search`, (c) =>
    runAuthPlacementRoute(c, ({ repo, req }) => {
      const limit = optionalPositiveInt(c.req.query("limit"));
      return repo.searchContainerBlocks({ ...req, query: c.req.query("q") ?? "", ...(limit !== undefined ? { limit } : {}) });
    }),
  );

  app.get(`${containersBase}/block-events`, (c) =>
    runAuthPlacementRoute(c, ({ repo, req }) => {
      const filterBlockId = trimmedString(c.req.query("blockId"));
      const limit = optionalPositiveInt(c.req.query("limit"));
      return repo.listContainerBlockEvents({
        ...req, ...(filterBlockId ? { blockId: filterBlockId } : {}), ...(limit !== undefined ? { limit } : {}),
      });
    }),
  );

  app.get(`${containersBase}/blocks/:blockId`, (c) =>
    runAuthPlacementRoute(c, async ({ spaceId, containerId, blockId, repo, authUser, agentRun, blockReq }) => {
      const result = await repo.readContainerBlock(blockReq);
      notifyPlacementAttention(c, agentRun, result.block.containerKind, containerId, blockId, "reading");
      if (agentRun && result.block.containerKind === "page") {
        const targetSlug = result.block.headingSlug?.trim() || "";
        const tasks: Promise<unknown>[] = [];
        if (c.env.RELAY_PAGE_SESSION) {
          tasks.push(sessionCall(c.env, spaceId, containerId, "/internal/view", { principal: sessionPrincipal(authUser), blockId: targetSlug }));
        }
        if (agentRun.channelId) {
          tasks.push(recordMemoryCursorTrail(c.env, {
            requestId: crypto.randomUUID(), spaceId, conversationId: agentRun.channelId, principal: runPrincipalOf(authUser),
            entries: [{ pageId: containerId, blockId: targetSlug || blockId, verb: "reading", scope: "block" }],
          }));
        }
        waitUntilSafe(c, Promise.allSettled(tasks));
      }
      return result;
    }),
  );

  const placementFanoutPayload = (
    spaceId: string,
    containerId: string,
    action: "placed" | "moved" | "removed",
    p: {
      containerKind: "channel" | "page"; blockId: string; homeContainerId: string; updatedAt: string;
      position?: string; parentBlockId?: string | null; role?: ContainerBlockRole; localSequence?: number;
    },
  ) => ({
    spaceId, containerId, containerKind: p.containerKind, blockId: p.blockId, homeContainerId: p.homeContainerId,
    action, updatedAt: p.updatedAt,
    ...(action === "removed" ? {} : {
      position: p.position, parentBlockId: p.parentBlockId, role: p.role, localSequence: p.localSequence,
    }),
  });

  app.post(`${containersBase}/blocks/place`, (c) =>
    runAuthPlacementRoute(c, async ({ spaceId, containerId, repo, principal, agentRun }) => {
      const body = await readJsonObject(c);
      const targetBlockId = trimmedString(body.blockId) ?? "";
      const result = await repo.placeBlock({
        requestId: crypto.randomUUID(), spaceId, principal, blockId: targetBlockId, targetContainerId: containerId,
        ...parseAnchorOptions(body), ...(typeof body.headingSlug === "string" ? { headingSlug: body.headingSlug } : {}),
      });
      notifyPlacementAttention(c, agentRun, result.placement.containerKind, containerId, targetBlockId, "editing");
      await dispatchPlacementChangedFanout(c, placementFanoutPayload(spaceId, containerId, "placed", result.placement));
      return result;
    }, 201),
  );

  app.post(`${containersBase}/blocks/:blockId/move`, (c) =>
    runAuthPlacementRoute(c, async ({ spaceId, containerId, blockId, repo, agentRun, blockReq }) => {
      const result = await repo.movePlacedBlock({ ...blockReq, ...parseAnchorOptions(await readJsonObject(c)) });
      notifyPlacementAttention(c, agentRun, result.placement.containerKind, containerId, blockId, "editing");
      await dispatchPlacementChangedFanout(c, placementFanoutPayload(spaceId, containerId, "moved", result.placement));
      return result;
    }),
  );

  app.delete(`${containersBase}/blocks/:blockId`, (c) =>
    runAuthPlacementRoute(c, async ({ spaceId, containerId, repo, blockReq }) => {
      const result = await repo.unplaceBlock(blockReq);
      await dispatchPlacementChangedFanout(c, placementFanoutPayload(spaceId, containerId, "removed", result.placement));
      return result;
    }),
  );

  app.patch(`${containersBase}/blocks/:blockId`, (c) =>
    runAuthPlacementRoute(c, async ({ spaceId, containerId, blockId, repo, authUser, principal, agentRun, blockReq }) => {
      const body = await readJsonObject(c);
      const expectedVersion = optionalPositiveInt(body.expectedVersion);
      const sourceExecutionId = trimmedString(body.sourceExecutionId);
      const nextBody = typeof body.body === "string" ? body.body : "";
      const { block: existing } = await repo.readContainerBlock(blockReq);
      if (existing.homeContainerKind === "channel") {
        const receipt = await channelMessageCommand(c.env, existing.homeContainerId, "edit-message", {
          commandId: `block-placement-edit:${crypto.randomUUID()}`, messageId: blockId, channelId: existing.homeContainerId,
          body: nextBody, principal,
          ...(expectedVersion !== undefined ? { expectedEntityVersion: expectedVersion } : {}),
          ...(sourceExecutionId ? { sourceExecutionId } : {}),
          actorSnapshot: {
            kind: principal.kind, label: principal.label ?? principal.id,
            ...(agentRun ? { instanceId: agentRun.instanceId, agentId: principal.id } : { userId: principal.id }),
          },
        });
        const committedBody = typeof receipt.body === "string" ? receipt.body : nextBody;
        notifyPlacementAttention(
          c, agentRun, "channel", existing.homeContainerId, blockId, "editing",
          computeEditCursorSpan(existing.body, committedBody),
        );
        const { block: refreshed } = await repo.readContainerBlock({ ...blockReq, requestId: crypto.randomUUID() });
        const entityVersion = typeof receipt.entityVersion === "number" ? receipt.entityVersion : refreshed.entityVersion;
        return {
          kind: "edit" as const, blockId, homeContainerId: existing.homeContainerId, homeContainerKind: "channel" as const,
          entityVersion, revision: entityVersion, contentHash: refreshed.contentHash, body: committedBody,
          updatedAt: typeof receipt.editedAt === "string" ? receipt.editedAt : refreshed.updatedAt, nonHomeTargets: [],
        };
      }
      const result = await repo.editPlacedBlockContent({
        ...blockReq, body: nextBody,
        ...(expectedVersion !== undefined ? { expectedVersion } : {}),
        ...(sourceExecutionId ? { sourceExecutionId } : {}),
      });
      notifyPlacementAttention(
        c, agentRun, result.homeContainerKind, result.homeContainerId, result.blockId, "editing",
        computeEditCursorSpan(existing.body, nextBody),
      );
      if (result.kind === "edit") {
        const tasks: Promise<unknown>[] = [];
        if (result.homeContainerKind === "page") {
          const authorLabel = principal.kind === "user" || principal.kind === "agent" ? (principal.label ?? principal.id) : "external";
          tasks.push((async () => {
            const shardOutcome = await syncHomePageSessionBlockShard(c.env, {
              spaceId, pageId: result.homeContainerId, blockId: result.blockId, entityVersion: result.entityVersion,
              contentHash: result.contentHash, body: result.body, authorLabel,
            });
            if (!shardOutcome.applied && shardOutcome.reason !== "session_inactive" && c.env.RELAY_PAGE_SESSION) {
              await reloadPageSession(c.env, spaceId, result.homeContainerId, authUser);
            }
          })());
          if (principal.kind === "user" || principal.kind === "agent") {
            const pagePrincipal = principal.kind === "agent"
              ? { kind: "agent" as const, id: principal.id, label: authorLabel, runProof: principal.runProof }
              : { kind: "user" as const, id: principal.id, label: authorLabel };
            tasks.push((async () => {
              const pageMeta = await pagesRepoOf(c.env).read({
                requestId: crypto.randomUUID(), spaceId, pageId: result.homeContainerId, principal: pagePrincipal,
              }).then((r) => ({ title: r.page.title, restricted: r.page.accessMode === "restricted" }))
                .catch(() => ({ title: "Memory", restricted: false }));
              const deliveryPrincipal = principal.kind === "agent"
                ? {
                    ...pagePrincipal,
                    ...(agentRun?.ownerUserId ? { ownerUserId: agentRun.ownerUserId } : {}),
                    ...(agentRun?.channelId ? { conversationId: agentRun.channelId } : {}),
                  }
                : pagePrincipal;
              await deliverPageEditToLinkedAgents(c.env, {
                spaceId, pageId: result.homeContainerId, pageTitle: pageMeta.title, restricted: pageMeta.restricted,
                revision: result.entityVersion, previousBody: result.previousBody ?? "", nextBody: result.body,
                principal: deliveryPrincipal, sourceConversationIds: [containerId], fromLiveSocket: false, updatedAt: result.updatedAt,
              });
            })());
          }
        }
        if (result.nonHomeTargets.length > 0) {
          tasks.push(fanoutBlockUpdatedToNonHomeContainers(c.env, {
            spaceId, blockId: result.blockId, entityVersion: result.entityVersion,
            contentHash: result.contentHash, body: result.body, updatedAt: result.updatedAt,
          }));
        }
        if (tasks.length > 0) await Promise.allSettled(tasks);
      }
      const { previousBody: _previousBody, ...publicResult } = result;
      return publicResult;
    }),
  );

  app.post("/api/spaces/:spaceId/blocks/:blockId/transfer-home", (c) =>
    runAuthPlacementRoute(c, async ({ spaceId, blockId, repo, authUser, principal }) => {
      const body = await readJsonObject(c);
      const result = await repo.transferHome({
        requestId: crypto.randomUUID(), spaceId, principal, blockId,
        targetContainerId: trimmedString(body.targetContainerId) ?? "",
        confirmExposureWidening: body.confirmExposureWidening === true,
        ...(typeof body.keepInOldHome === "boolean" ? { keepInOldHome: body.keepInOldHome } : {}),
        ...parseAnchorOptions(body),
      });
      if (result.transferred && result.placement) {
        const home = {
          spaceId, blockId, homeContainerId: result.newHomeContainerId, homeContainerKind: result.newHomeContainerKind,
          action: "home_transferred" as const, updatedAt: result.placement.updatedAt,
        };
        const tasks: Promise<unknown>[] = [
          fanoutBlockPlacementChanged(c.env, {
            ...home, containerId: result.newHomeContainerId, containerKind: result.newHomeContainerKind,
            position: result.placement.position, parentBlockId: result.placement.parentBlockId,
            role: result.placement.role, localSequence: result.placement.localSequence,
          }).catch(() => undefined),
          fanoutBlockPlacementChanged(c.env, {
            ...home, containerId: result.oldHomeContainerId, containerKind: result.oldHomeContainerKind,
          }).catch(() => undefined),
        ];
        if (c.env.RELAY_PAGE_SESSION) {
          for (const [kind, id] of [
            [result.newHomeContainerKind, result.newHomeContainerId],
            [result.oldHomeContainerKind, result.oldHomeContainerId],
          ] as const) {
            if (kind === "page") tasks.push(reloadPageSession(c.env, spaceId, id, authUser));
          }
        }
        await Promise.allSettled(tasks);
      }
      return result;
    }),
  );

  app.get("/api/public/spaces/:spaceId/pages/:pageId/blocks", (c) =>
    runPlacementRoute(c, ({ spaceId, containerId, repo }) =>
      repo.listContainerBlocks({ requestId: crypto.randomUUID(), spaceId, principal: { kind: "public" }, containerId }),
    ),
  );

  app.get("/api/spaces/:spaceId/pages/:pageId/reader/blocks", (c) =>
    runPlacementRoute(c, async ({ spaceId, containerId, repo }) => {
      const authUser = requireHumanAuth(await requireAuth(c.req.raw, c.env));
      const { audience } = await pagesRepoOf(c.env).sharedRead({
        requestId: crypto.randomUUID(), spaceId, pageId: containerId, userId: authUser.id, email: authUser.email, record: false,
      });
      const readerPrincipal: BlockPlacementPrincipal = audience === "member"
        ? { kind: "user", id: authUser.id }
        : audience === "guest"
          ? { kind: "guest", userId: authUser.id, email: authUser.email }
          : { kind: "public" };
      return repo.listContainerBlocks({ requestId: crypto.randomUUID(), spaceId, principal: readerPrincipal, containerId });
    }),
  );
}
