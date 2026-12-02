import { HUB_ROUTES } from "@xmatrix/protocol";
import type { Hono } from "hono";
import type { Env } from "./types";
import { connectorGoogleChatRoomRepository } from "./connectors/credentials";
import { googleChatNativeApp } from "./connectors/googlechat-native";
import { googleChatSource } from "./connectors/googlechat-events";
import { registerRoomLinkRoute } from "./index-routes-group-link";

/** Human-only confirmation initiation; no Agent tool can mint or read the challenge. */
export function registerGoogleChatRoutes(app: Hono<{ Bindings: Env }>): void {
  registerRoomLinkRoute(app, {
    methods: ["GET", "POST"], provider: "googlechat", label: "Google Chat",
    path: HUB_ROUTES.space_app_connection_googlechat_link(":spaceId"),
    unconfiguredError: "Google Chat app is not configured", nonObjectError: "Name a Google Chat space",
    native: googleChatNativeApp,
    async onGet(c, { native, spaceId }) {
      const binding = await connectorGoogleChatRoomRepository(c.env).resolve({ requestId: crypto.randomUUID(), app: native.app, spaceId, forCheck: true });
      return c.json({ binding: binding ? { chatSpace: binding.chatSpace,
        sourceRef: await googleChatSource(binding.chatSpace) } : null }, 200, { "cache-control": "private, no-store" });
    },
    async onMutate(c, { native, spaceId, userId, payload }) {
      const chatSpace = payload.chatSpace;
      if (typeof chatSpace !== "string" || Object.keys(payload).some(key => key !== "chatSpace")) {
        return c.json({ error: "Name a Google Chat space" }, 400);
      }
      await native.client.getSpace(chatSpace);
      const attempt = await connectorGoogleChatRoomRepository(c.env).begin({ requestId: crypto.randomUUID(), app: native.app, spaceId, actorUserId: userId, chatSpace });
      return c.json(attempt, 200, { "cache-control": "private, no-store" });
    },
    errorMessage: status => status === 404 ? "Space or Google Chat app membership not found"
      : status === 403 ? "Google Chat space access was not confirmed"
      : status === 409 ? "Google Chat connection changed or this room is already connected; start again"
      : status === 503 ? "Google Chat app is not configured or available" : "Google Chat space could not be confirmed",
  });
}
