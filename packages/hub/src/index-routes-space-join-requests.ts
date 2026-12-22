import type { Hono } from "hono";
import { productCommandId } from "./index-shared";
import { actorProfileFields, hubRouter, readJsonObject } from "./route-helpers";
import { decideSpaceJoinRequest, joinOpenSpace, listSpaceJoinRequests } from "./spaces";
import type { Env } from "./types";

export function registerIndexRoutesSpaceJoinRequests(app: Hono<{ Bindings: Env }>): void {
  const r = hubRouter(app);

  r.post("/api/spaces/:spaceId/join", { auth: "any" }, ({ c, user }) => {
    const spaceId = c.req.param("spaceId");
    return joinOpenSpace(c.env, {
      commandId: productCommandId(c.req.raw, "join-open-space", `${spaceId}:${user.id}`),
      spaceId, actorUserId: user.id, ...actorProfileFields(user),
    });
  });

  r.get("/api/spaces/:spaceId/join-requests", { auth: "any" }, async ({ c, user }) => {
    const joinRequests: unknown[] = [];
    let cursor: string | undefined;
    do {
      const page = await listSpaceJoinRequests(c.env, {
        spaceId: c.req.param("spaceId"), actorUserId: user.id, limit: 200, ...(cursor ? { cursor } : {}),
      });
      joinRequests.push(...(Array.isArray(page.joinRequests) ? page.joinRequests : []));
      cursor = typeof page.cursor === "string" && page.cursor ? page.cursor : undefined;
    } while (cursor);
    return { joinRequests };
  });

  r.post("/api/spaces/:spaceId/join-requests/:requestId/decide", { auth: "any" }, async ({ c, user }) => {
    const requestId = c.req.param("requestId");
    return decideSpaceJoinRequest(c.env, {
      commandId: productCommandId(c.req.raw, "decide-space-join-request", requestId),
      joinRequestId: requestId, actorUserId: user.id, approve: (await readJsonObject(c)).approve === true,
    });
  });
}
