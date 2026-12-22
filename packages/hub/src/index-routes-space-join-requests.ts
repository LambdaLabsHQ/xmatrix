/**
 * Admin side of approval-gated Space invite codes.
 *
 * An invite code that requires approval does not grant membership when it is
 * redeemed; it files a request. These are the two routes an admin needs to see
 * those requests and decide them.
 *
 * They live here rather than beside the other Space routes because
 * `index-routes-auth-space.ts` sits at the repository's 5000-line ceiling.
 */
import type { Hono } from "hono";
import type { Env } from "./types";
import { productCommandId } from "./index-shared";
import { actorProfileFields, hubRouter, readJsonObject } from "./route-helpers";
import { decideSpaceJoinRequest, joinOpenSpace, listSpaceJoinRequests } from "./spaces";

export function registerIndexRoutesSpaceJoinRequests(app: Hono<{ Bindings: Env }>): void {
  const routes = hubRouter(app);

  routes.post("/api/spaces/:spaceId/join", { auth: "any" }, ({ c, user: authUser }) => {
    const spaceId = c.req.param("spaceId");
    return joinOpenSpace(c.env, {
      commandId: productCommandId(c.req.raw, "join-open-space", `${spaceId}:${authUser.id}`),
      spaceId, actorUserId: authUser.id,
      ...actorProfileFields(authUser),
    });
  });

  routes.get("/api/spaces/:spaceId/join-requests", { auth: "any" }, async ({ c, user }) => {
    // Every pending request, not the first page: an admin cannot approve one
    // they were never shown.
    const joinRequests: unknown[] = [];
    let cursor: string | undefined;
    do {
      const page = await listSpaceJoinRequests(c.env, { spaceId: c.req.param("spaceId"), actorUserId: user.id, limit: 200,
        ...(cursor ? { cursor } : {}) });
      joinRequests.push(...(Array.isArray(page.joinRequests) ? page.joinRequests : []));
      cursor = typeof page.cursor === "string" && page.cursor ? page.cursor : undefined;
    } while (cursor);
    return { joinRequests };
  });

  routes.post("/api/spaces/:spaceId/join-requests/:requestId/decide", { auth: "any" }, async ({ c, user }) => {
    const body = await readJsonObject(c);
    const requestId = c.req.param("requestId");
    // The owning Space is resolved from the request id.
    return decideSpaceJoinRequest(c.env, {
      commandId: productCommandId(c.req.raw, "decide-space-join-request", requestId),
      joinRequestId: requestId, actorUserId: user.id, approve: body.approve === true,
    });
  });
}
