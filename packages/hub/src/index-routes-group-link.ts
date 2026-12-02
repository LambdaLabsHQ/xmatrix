import type { FeishuAppIdentity, TelegramAppIdentity } from "@xmatrix/db";
import type { Context, Hono } from "hono";
import type { Env } from "./types";
import { readBoundedRequestBody, requireAuth, requireHumanAuth, requestErrorStatus } from "./index-shared";
import { connectorCredentialRepository, connectorFeishuRoomRepository } from "./connectors/credentials";

const NO_STORE = { "cache-control": "private, no-store" } as const;

/** Shared Human-admin, bounded JSON, and status-mapped error shell for native room link routes. */
export function registerRoomLinkRoute<N>(app: Hono<{ Bindings: Env }>, config: {
  methods: ("GET" | "POST" | "DELETE")[]; provider: string; label: string;
  path: string; unconfiguredError: string; nonObjectError?: string;
  headers?: Record<string, string>;
  native: (env: Env) => N | undefined | Promise<N | undefined>;
  onGet: (c: Context<{ Bindings: Env }>, ctx: { native: N; spaceId: string }) => Promise<Response>;
  onMutate: (c: Context<{ Bindings: Env }>, ctx: { native: N; spaceId: string; userId: string; payload: Record<string, unknown> }) => Promise<Response>;
  errorMessage: (status: number) => string;
}): void {
  app.on(config.methods, config.path.replace("%3AspaceId", ":spaceId"), async c => {
    for (const [k, v] of Object.entries(config.headers ?? {})) c.header(k, v);
    try {
      const auth = await requireAuth(c.req.raw, c.env);
      if (auth.agentRun) return c.json({ error: `Linking ${config.label} requires a Human Space admin` }, 403);
      const user = requireHumanAuth(auth), spaceId = c.req.param("spaceId")!;
      await connectorCredentialRepository(c.env).readGenerated({ requestId: crypto.randomUUID(), spaceId,
        providerId: config.provider, actorUserId: user.id, generated: [] });
      const native = await config.native(c.env);
      if (!native) return c.json({ error: config.unconfiguredError }, 503);
      if (c.req.method === "GET") return await config.onGet(c, { native, spaceId });
      const bytes = await readBoundedRequestBody(c.req.raw, 1024);
      if (!bytes) return c.json({ error: `${config.label} selection is too large` }, 413);
      let body: unknown;
      try { body = JSON.parse(new TextDecoder().decode(bytes)); } catch { return c.json({ error: `Invalid ${config.label} selection` }, 400); }
      if (!body || typeof body !== "object" || Array.isArray(body)) {
        return c.json({ error: config.nonObjectError ?? `Invalid ${config.label} selection` }, 400);
      }
      return await config.onMutate(c, { native, spaceId, userId: user.id, payload: body as Record<string, unknown> });
    } catch (error) {
      const status = typeof (error as { status?: number }).status === "number" ? (error as { status: number }).status : requestErrorStatus(error);
      return c.json({ error: config.errorMessage(status) }, status as 400 | 401 | 403 | 404 | 409 | 413 | 500 | 502 | 503);
    }
  });
}

type Native = { app: FeishuAppIdentity | TelegramAppIdentity };
/** Both group providers retain Human admin authority, private challenges and bounded exact unlink. */
export function registerGroupLinkRoutes<N extends Native>(app: Hono<{ Bindings: Env }>, config: {
  provider: "feishu" | "telegram"; label: string; path: (spaceId: string) => string;
  native: (env: Env) => Promise<N | undefined>; rooms: (env: Env) => ReturnType<typeof connectorFeishuRoomRepository>;
  source: (chatSpace: string) => string | Promise<string>; selection: (payload: Record<string, unknown>) => string;
  getChat: (env: Env, native: N, chatSpace: string) => Promise<{ botUsername?: string }>;
}): void {
  registerRoomLinkRoute(app, {
    methods: ["GET", "POST", "DELETE"], provider: config.provider, label: config.label,
    path: config.path(":spaceId"), unconfiguredError: `${config.label} company app is not configured`,
    nonObjectError: `Choose a ${config.label} group`, native: config.native,
    async onGet(c, { native, spaceId }) {
      const bindings = await config.rooms(c.env).list({ requestId: crypto.randomUUID(), app: native.app, spaceId, forCheck: true });
      return c.json({ bindings: await Promise.all(bindings.map(async binding => ({ chatSpace: binding.chatSpace,
        sourceRef: await config.source(binding.chatSpace) }))) }, 200, NO_STORE);
    },
    async onMutate(c, { native, spaceId, userId, payload }) {
      const rooms = config.rooms(c.env), chatSpace = config.selection(payload);
      if (c.req.method === "DELETE") {
        await rooms.unlink({ requestId: crypto.randomUUID(), app: native.app, spaceId, actorUserId: userId, chatSpace });
        return c.json({ ok: true }, 200, NO_STORE);
      }
      const bot = await config.getChat(c.env, native, chatSpace);
      const attempt = await rooms.begin({ requestId: crypto.randomUUID(), app: native.app, spaceId, actorUserId: userId, chatSpace });
      return c.json({ ...attempt, ...bot }, 200, NO_STORE);
    },
    errorMessage: status => status === 404 ? `Space or ${config.label} app membership not found`
      : status === 403 ? `${config.label} group access was not confirmed`
      : status === 409 ? `${config.label} authorization changed or this group is already connected; start again`
      : status === 503 ? `${config.label} app is not configured or available` : `${config.label} group could not be confirmed`,
  });
}
