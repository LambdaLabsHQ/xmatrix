import { HUB_ROUTES } from "@xmatrix/protocol";
import type { Hono } from "hono";
import type { Env } from "./types";
import { connectorTeamsRoomRepository } from "./connectors/credentials";
import { teamsNativeApp } from "./connectors/teams-native";
import { teamsSource } from "./connectors/teams-events";
import { registerRoomLinkRoute } from "./index-routes-group-link";

/** Human admin initiation; no Agent tool can mint, list or consume these private capabilities. */
export function registerTeamsRoutes(app: Hono<{ Bindings: Env }>): void {
  registerRoomLinkRoute(app, {
    methods: ["GET", "POST", "DELETE"], provider: "teams", label: "Teams",
    path: HUB_ROUTES.space_app_connection_teams_link(":spaceId"),
    unconfiguredError: "Teams company app is not configured",
    headers: { "cache-control": "private, no-store", "referrer-policy": "no-referrer" },
    native: teamsNativeApp,
    async onGet(c, { native, spaceId }) {
      const rooms = connectorTeamsRoomRepository(c.env);
      const binding = await rooms.resolve({ requestId: crypto.randomUUID(), app: native.app, spaceId, forCheck: true });
      const pending = await rooms.pending({ requestId: crypto.randomUUID(), app: native.app, spaceId });
      return c.json({ pending, binding: binding ? { chatSpace: binding.chatSpace, sourceRef: teamsSource(binding.chatSpace),
        conversationType: binding.teamsReference?.conversationType } : null });
    },
    async onMutate(c, { native, spaceId, userId, payload }) {
      const rooms = connectorTeamsRoomRepository(c.env);
      if (c.req.method === "DELETE") {
        if (typeof payload.chatSpace !== "string" || !/^room-[a-f0-9]{64}$/u.test(payload.chatSpace) || Object.keys(payload).length !== 1) {
          return c.json({ error: "Select the connected Teams conversation" }, 400);
        }
        await rooms.unlink({ requestId: crypto.randomUUID(), app: native.app, spaceId, actorUserId: userId, chatSpace: payload.chatSpace });
        return c.json({ ok: true });
      }
      if (Object.keys(payload).length !== 0) return c.json({ error: "Teams chooses the conversation during native confirmation" }, 400);
      const attempt = await rooms.begin({ requestId: crypto.randomUUID(), app: native.app, spaceId, actorUserId: userId, chatSpace: "pending" });
      return c.json({ nonce: attempt.nonce, expiresAt: attempt.expiresAt });
    },
    errorMessage: status => status === 404 ? "Space or Teams connection not found"
      : status === 409 ? "Teams authorization changed; start again"
      : status === 503 ? "Teams app is not configured or available" : "Teams connection could not be confirmed",
  });
}
