import type { Hono } from "hono";
import type { Env } from "./types";
import { quotaRetryRepository } from "./agent-quota-retry";
import { wakeAgentLaunchCoordinator } from "./agent-launch-coordinator-wake";
import { hubRouter, PRIVATE_NO_STORE, readJsonObjectOrNull } from "./route-helpers";

export function registerQuotaRetryRoutes(app: Hono<{ Bindings: Env }>): void {
  const path = "/api/channels/:channelId/quota-retries/:retryId";
  const routes = hubRouter(app, { headers: PRIVATE_NO_STORE });

  routes.get(path, { auth: "human" }, async ({ c, user }) => {
    const channelId = c.req.param("channelId");
    const { repository } = await quotaRetryRepository(c.env, channelId);
    return repository.read({ channelId, actorUserId: user.id, id: c.req.param("retryId") });
  });

  routes.post(path, { auth: "human", status: 202 }, async ({ c, user }) => {
    const body = await readJsonObjectOrNull(c);
    if (
      !body ||
      Object.keys(body).some((k) => k !== "action") ||
      (body.action !== "wait" && body.action !== "check" && body.action !== "cancel")
    ) {
      return c.json({ error: "Invalid quota retry choice" }, 400);
    }
    const channelId = c.req.param("channelId");
    const id = c.req.param("retryId");
    const { repository } = await quotaRetryRepository(c.env, channelId);
    await repository.choose({ channelId, actorUserId: user.id, id, action: body.action });
    await wakeAgentLaunchCoordinator(c.env, channelId, ["quotaRetry"]);
    return repository.read({ channelId, actorUserId: user.id, id });
  });
}
