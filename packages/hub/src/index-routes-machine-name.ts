import type { Hono } from "hono";
import { getMachineName, nameMachine, renameMachine, setMachineAutoAssign, type AuthorityDatabase } from "@xmatrix/db";
import type { Env } from "./types";
import { requireAuth } from "./index-shared";
import { machineDatabase } from "./machines";
import { hubRouter, PRIVATE_NO_STORE, readBoundedJsonObject, withHubRoute } from "./route-helpers";

export function registerMachineNameRoutes(app: Hono<{ Bindings: Env }>, dependencies: {
  authenticate?: typeof requireAuth; database?: AuthorityDatabase;
} = {}): void {
  const authenticate = dependencies.authenticate ?? requireAuth;
  const routes = hubRouter(app, { errors: "private", headers: PRIVATE_NO_STORE, authenticate });
  /** One owner-only write: its JSON body's `field`, handed to `write`. */
  const ownerWrite = (refusal: string, field: string,
    write: (database: AuthorityDatabase, input: { requestId: string; ownerUserId: string; machineId: string; value: unknown }) => Promise<unknown>,
  ) => withHubRoute({
    auth: { kind: "human", forbidden: refusal },
    errors: "private",
    headers: PRIVATE_NO_STORE,
    authenticate,
  }, async ({ c, user }) => {
    const parsed = await readBoundedJsonObject(c.req.raw, 1_024);
    if (!parsed.ok) {
      return parsed.reason === "too_large"
        ? Response.json({ error: "Machine request too large" }, { status: 413 })
        : Response.json({ error: "Invalid Machine request" }, { status: 400 });
    }
    return write(machineDatabase(c.env, dependencies.database), {
      requestId: crypto.randomUUID(), ownerUserId: user.id, machineId: c.req.param("machineId") ?? "", value: parsed.body[field],
    });
  });
  const writeName = (create: boolean) => ownerWrite("Renaming a Machine requires its owner", "name",
    (database, { value, ...input }) => (create ? nameMachine : renameMachine)(database, { ...input, name: value }));
  app.put("/api/machines/:machineId/name", writeName(false));
  app.post("/api/machines/:machineId/name", writeName(true));
  app.put("/api/machines/:machineId/auto-assign", ownerWrite("Changing automatic assignment requires the Machine's owner",
    "autoAssign", (database, { value, ...input }) => setMachineAutoAssign(database, { ...input, autoAssign: value })));
  routes.get("/api/machines/:machineId/name", {
    auth: { kind: "human", forbidden: "Reading a Machine name requires its owner" },
  }, ({ c, user }) => getMachineName(machineDatabase(c.env, dependencies.database), {
    requestId: crypto.randomUUID(), ownerUserId: user.id, machineId: c.req.param("machineId") ?? "",
  }));
}
