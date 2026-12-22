import type { Hono } from "hono";
import { daemonStopTargets, issueDaemonStopsForArchivedChannelTree } from "./product-agent-intervention-authority-adapter";
import { hubRouter, PRIVATE_NO_STORE } from "./route-helpers";
import { acknowledgeChannelTransfer, createChannelTransfer, listChannelTransfers } from "./spaces";
import type { Env } from "./types";

export function registerChannelTransferRoutes(app: Hono<{ Bindings: Env }>): void {
  const r = hubRouter(app, { errors: "private", headers: PRIVATE_NO_STORE });

  r.post("/api/channels/:channelId/transfer-proposals", { auth: "any" }, async ({ c, user }) => {
    const channelId = c.req.param("channelId");
    const body = await c.req.json<Record<string, unknown>>();
    if (user.agentRun && channelId !== user.agentRun.channelId) return c.json({ error: "Birth Channel required" }, 403);
    if (body.parentChannelId !== undefined) {
      return c.json({ error: "A conversation moves to another Space on its own; it has no parent there.", code: "channel_hierarchy_retired" }, 410);
    }
    return createChannelTransfer(c.env, {
      proposalId: typeof body.proposalId === "string" ? body.proposalId : crypto.randomUUID(),
      channelId, targetSpaceId: String(body.spaceId ?? ""),
      principal: user.agentRun ? { kind: "agent", id: user.agentRun.agentId } : { kind: "user", id: user.id },
    });
  });

  r.get("/api/spaces/:spaceId/channel-transfers", { auth: "human" }, ({ c, user }) => {
    const channelId = c.req.query("channelId");
    return listChannelTransfers(c.env, {
      spaceId: c.req.param("spaceId"), ...(channelId ? { channelId } : {}), principal: { kind: "user", id: user.id },
    });
  });

  r.post("/api/spaces/:spaceId/channel-transfers/:proposalId/ack", { auth: "human" }, async ({ c, user }) => {
    const proposalId = c.req.param("proposalId");
    const body = await c.req.json<Record<string, unknown>>();
    const { stopTargets: rawStopTargets, ...payload } = await acknowledgeChannelTransfer(c.env, {
      sourceSpaceId: c.req.param("spaceId"), proposalId,
      role: body.role as "outbound" | "inbound", principal: { kind: "user", id: user.id },
    });
    const stopTargets = daemonStopTargets(rawStopTargets);
    if (stopTargets.length > 0) {
      c.executionCtx.waitUntil(issueDaemonStopsForArchivedChannelTree({
        env: c.env, actorUserId: user.id, rootChannelId: `transfer:${proposalId}`,
        reason: "The Channel moved to another Space", targets: stopTargets,
      }));
    }
    return payload;
  });
}
