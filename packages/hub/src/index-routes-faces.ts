import { readAgentFaces, readUserFaces, userFacesOf } from "@xmatrix/db";
import { MAX_FACES_PER_READ, type FacesRead } from "@xmatrix/protocol";
import type { Hono } from "hono";
import { authAuthority, authPostgresTransaction, requireAuthD1 } from "./auth-authority";
import { createPostgresAuthorityDatabase } from "./postgres-authority-fleet";
import { POSTGRES_MESSAGE_CONNECT_TIMEOUT_MS } from "./postgres-message-database-policy";
import { hubRouter, PRIVATE_NO_STORE, type HubContext } from "./route-helpers";
import type { Env } from "./types";

const facesDatabaseOptions = {
  applicationName: "xmatrix-faces",
  connectTimeoutMs: POSTGRES_MESSAGE_CONNECT_TIMEOUT_MS,
  statementTimeoutMs: 5_000,
  transactionTimeoutMs: 10_000,
  lockTimeoutMs: 2_000,
} as const;

async function accountFaces(env: Env, userIds: readonly string[]): Promise<FacesRead["users"]> {
  if (userIds.length === 0) return [];
  if (authAuthority(env) === "postgres") {
    return authPostgresTransaction(env, "faces.users", (tx) => readUserFaces(tx, userIds), { statement: "single_read" });
  }
  const { results } = await requireAuthD1(env).prepare(
    `SELECT "id", "image" FROM "user" WHERE "id" IN (${userIds.map(() => "?").join(",")})`,
  ).bind(...userIds).all<{ id: string; image: string | null }>();
  return userFacesOf(userIds, results);
}

const ids = (c: HubContext, name: string) =>
  [...new Set((c.req.queries(name) ?? []).map((id) => id.trim()).filter((id) => id && id.length <= 300))];

export function registerFaceRoutes(app: Hono<{ Bindings: Env }>): void {
  hubRouter(app).get("/api/spaces/:spaceId/faces", {
    auth: "any", errors: "authority", headers: PRIVATE_NO_STORE,
  }, async ({ c, user }): Promise<FacesRead | Response> => {
    const users = ids(c, "user");
    const agents = ids(c, "agent");
    if (users.length + agents.length > MAX_FACES_PER_READ) {
      return c.json({ code: "faces_too_many", message: `At most ${MAX_FACES_PER_READ} faces are read at once` }, 400);
    }
    const agentFaces = await readAgentFaces(createPostgresAuthorityDatabase(c.env, facesDatabaseOptions), {
      requestId: crypto.randomUUID(), spaceId: c.req.param("spaceId"), userId: user.id, instanceIds: agents,
    });
    return { users: await accountFaces(c.env, users), agents: agentFaces };
  });
}
