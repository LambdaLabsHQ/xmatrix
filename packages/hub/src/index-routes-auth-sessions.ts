import type { Hono } from "hono";
import { HUB_ROUTES } from "@xmatrix/protocol";
import {
  accessTokenSessionId,
  listSignedInSessions,
  revokeOtherSignedInSessions,
  revokeSignedInSession,
} from "./auth-sessions";
import { readBearerToken } from "./auth";
import { failureResponse } from "./error-contract";
import { requestFailure } from "./index-shared";
import { logAuthMetric } from "./auth-observability";
import { hubRouter, NO_STORE, readJsonObject } from "./route-helpers";
import type { Env } from "./types";

/** A signed-in person's own sessions: list them, end one, or end all the others. Agents cannot. */
export function registerAuthSessionRoutes(app: Hono<{ Bindings: Env }>): void {
  const routes = hubRouter(app, { errors: (_c, error) => failureResponse(requestFailure(error)) });

  routes.get(HUB_ROUTES.me_sessions, { auth: "human", headers: NO_STORE }, ({ c, user }) => {
    const current = accessTokenSessionId(readBearerToken(c.req.header("authorization")) ?? undefined);
    return listSignedInSessions(c.env, user.id, current);
  });

  routes.post(HUB_ROUTES.me_session_revoke, { auth: "human" }, async ({ c, user }) => {
    const { sessionId } = await readJsonObject(c);
    if (typeof sessionId !== "string" || !sessionId || sessionId.length > 128) {
      return c.json({ error: "sessionId is required" }, 400);
    }
    const revoked = await revokeSignedInSession(c.env, user.id, sessionId);
    await logAuthMetric({ routeGroup: "session_revoke", status: revoked ? 200 : 404, outcome: revoked ? "revoked" : "unknown", userId: user.id });
    return revoked ? { ok: true } : c.json({ error: "That session is already signed out" }, 404);
  });

  routes.post(HUB_ROUTES.me_sessions_revoke_others, { auth: "human" }, async ({ c, user }) => {
    const { scope } = await readJsonObject(c);
    if (scope !== "browsers" && scope !== "everything") {
      return c.json({ error: "scope must be browsers or everything" }, 400);
    }
    const current = accessTokenSessionId(readBearerToken(c.req.header("authorization")) ?? undefined);
    const revoked = await revokeOtherSignedInSessions(c.env, user.id, current, scope);
    await logAuthMetric({ routeGroup: "session_revoke_others", status: 200, outcome: scope, userId: user.id });
    return { revoked };
  });
}
