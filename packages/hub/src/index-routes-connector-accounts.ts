import { HUB_ROUTES } from "@xmatrix/protocol";
import type { Context, Hono } from "hono";
import { checkAppConnection } from "./app-connection-check";
import { upsertAppConnection } from "./apps";
import type { AuthUser } from "./auth";
import { listCloudflareLogins, removeCloudflareLogin } from "./connectors/cloudflare-logins";
import { connectorStripeAccountRepository } from "./connectors/credentials";
import { listMailboxes, updateMailbox } from "./connectors/gmail-mailboxes";
import { ProviderRequestError } from "./connectors/http";
import { STRIPE_ACCOUNT_ID } from "./connectors/stripe-oauth";
import { connectXAccount, listXAccounts, removeXAccount, validateXOAuth1Credentials } from "./connectors/x-accounts";
import { jsonErrors, readBoundedRequestBody, requestErrorStatus, requireAuth, requireHumanAuth } from "./index-shared";
import type { Env } from "./types";

const NO_STORE = { "cache-control": "private, no-store" } as const;
const UUID = /^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/u;
const routePattern = (route: string) => route.replace(/%3A/gu, ":");

async function readJson(request: Request, maxBytes: number): Promise<Record<string, unknown> | "too_large" | "invalid"> {
  const bytes = await readBoundedRequestBody(request, maxBytes);
  if (!bytes) return "too_large";
  try {
    const parsed = JSON.parse(new TextDecoder().decode(bytes));
    return parsed && typeof parsed === "object" && !Array.isArray(parsed) ? parsed as Record<string, unknown> : "invalid";
  } catch { return "invalid"; }
}

async function reconcileCollection(env: Env, spaceId: string, userId: string, providerId: string, prefix: string, remaining: number) {
  if (remaining) {
    await checkAppConnection(env, { spaceId, providerId, userId, commandId: `${prefix}-remove-check:${crypto.randomUUID()}` });
  } else {
    await upsertAppConnection(env, { commandId: `${prefix}-empty:${crypto.randomUUID()}`, spaceId, providerId, actorUserId: userId, body: { status: "disconnected" } });
  }
}

function registerAdminCollection(app: Hono<{ Bindings: Env }>, config: {
  methods: ("GET" | "POST" | "PUT" | "DELETE")[]; routes: string[]; agentDenied: string;
  deniedError?: string; fallbackError: string;
  handle: (c: Context<{ Bindings: Env }>, user: AuthUser, spaceId: string) => Promise<Response>;
}) {
  app.on(config.methods, config.routes.map(routePattern), async c => {
    try {
      const auth = await requireAuth(c.req.raw, c.env);
      if (auth.agentRun) return c.json({ error: config.agentDenied }, 403);
      return await config.handle(c, requireHumanAuth(auth), c.req.param("spaceId")!);
    } catch (error) {
      const status = error instanceof ProviderRequestError ? error.status : requestErrorStatus(error);
      const message = error instanceof ProviderRequestError ? error.message
        : config.deniedError && (status === 403 || status === 404) ? config.deniedError : config.fallbackError;
      return c.json({ error: message }, status as 400 | 401 | 403 | 404 | 409 | 500 | 502 | 503);
    }
  });
}

/** Admin-only Space connector account/mailbox/login management; tokens never leave the Hub. */
export function registerConnectorAccountRoutes(app: Hono<{ Bindings: Env }>): void {
  registerAdminCollection(app, {
    methods: ["GET", "DELETE"],
    routes: [HUB_ROUTES.space_app_connection_cloudflare_logins(":spaceId"), HUB_ROUTES.space_app_connection_cloudflare_login(":spaceId", ":loginId")],
    agentDenied: "A Space admin manages Cloudflare logins",
    deniedError: "Only a Space owner or admin manages Cloudflare logins",
    fallbackError: "Cloudflare logins could not be managed",
    async handle(c, user, spaceId) {
      if (c.req.method === "GET") return c.json({ logins: await listCloudflareLogins(c.env, { spaceId, actorUserId: user.id }) }, 200, NO_STORE);
      const id = c.req.param("loginId");
      if (!id || !UUID.test(id)) return c.json({ error: "Name the Cloudflare login" }, 400);
      const logins = await removeCloudflareLogin(c.env, { spaceId, actorUserId: user.id, id });
      await reconcileCollection(c.env, spaceId, user.id, "cloudflare", "cloudflare-login", logins.length);
      return c.json({ logins }, 200, NO_STORE);
    },
  });

  registerAdminCollection(app, {
    methods: ["GET", "POST", "DELETE"],
    routes: [HUB_ROUTES.space_app_connection_x_accounts(":spaceId"), HUB_ROUTES.space_app_connection_x_account(":spaceId", ":accountId")],
    agentDenied: "A Space admin manages X accounts",
    fallbackError: "X accounts could not be managed",
    async handle(c, user, spaceId) {
      if (c.req.method === "GET") return c.json({ accounts: await listXAccounts(c.env, { spaceId, actorUserId: user.id }) }, 200, NO_STORE);
      if (c.req.method === "POST") {
        const body = await readJson(c.req.raw, 16_384);
        if (body === "too_large") return c.json({ error: "Request is too large" }, 413);
        if (body === "invalid") return c.json({ error: "Provide valid X OAuth 1.0a credentials" }, 400);
        const expectedAccountId = typeof body.expectedAccountId === "string" && body.expectedAccountId.trim()
          ? body.expectedAccountId.trim() : undefined;
        if (expectedAccountId !== undefined && !/^[1-9][0-9]{0,19}$/u.test(expectedAccountId)) {
          return c.json({ error: "Invalid X account ID" }, 400);
        }
        const credentials = validateXOAuth1Credentials(body);
        const accounts = await connectXAccount(c.env, { spaceId, actorUserId: user.id, credentials, expectedAccountId });
        await reconcileCollection(c.env, spaceId, user.id, "x", "x-account", accounts.length);
        return c.json({ accounts }, 200, NO_STORE);
      }
      const body = await readJson(c.req.raw, 512);
      if (body === "too_large") return c.json({ error: "Request is too large" }, 413);
      const id = c.req.param("accountId");
      if (!id || !/^[1-9][0-9]{0,19}$/u.test(id) || body === "invalid" || typeof body.generation !== "string") {
        return c.json({ error: "Name the X account and current authorization generation" }, 400);
      }
      const accounts = await removeXAccount(c.env, { spaceId, actorUserId: user.id, id, generation: body.generation });
      await reconcileCollection(c.env, spaceId, user.id, "x", "x-account", accounts.length);
      return c.json({ accounts }, 200, NO_STORE);
    },
  });

  registerAdminCollection(app, {
    methods: ["GET", "PUT"],
    routes: [HUB_ROUTES.space_app_connection_gmail_mailboxes(":spaceId")],
    agentDenied: "Gmail mailboxes are managed by a Space admin",
    deniedError: "Only a Space owner or admin manages Gmail mailboxes",
    fallbackError: "Gmail mailboxes could not be updated",
    async handle(c, user, spaceId) {
      if (c.req.method === "GET") return c.json({ mailboxes: await listMailboxes(c.env, { spaceId, actorUserId: user.id }) }, 200, NO_STORE);
      const body = await readJson(c.req.raw, 1024);
      if (body === "too_large") return c.json({ error: "Request is too large" }, 413);
      if (body === "invalid" || typeof body.address !== "string" || (body.owner !== null && typeof body.owner !== "string")) {
        return c.json({ error: "Invalid mailbox request" }, 400);
      }
      return c.json({ mailboxes: await updateMailbox(c.env, { spaceId, actorUserId: user.id, address: body.address, owner: body.owner }) }, 200, NO_STORE);
    },
  });

  const stripeRoutes = [HUB_ROUTES.space_app_connection_stripe_accounts(":spaceId"),
    HUB_ROUTES.space_app_connection_stripe_account(":spaceId", ":accountId")].map(routePattern);
  app.on(["GET", "DELETE"], stripeRoutes, c => jsonErrors(c, async () => {
    const auth = await requireAuth(c.req.raw, c.env);
    if (auth.agentRun) return c.json({ error: "A Space admin manages Stripe accounts" }, 403);
    const user = requireHumanAuth(auth), spaceId = c.req.param("spaceId")!;
    if (c.req.method === "GET") {
      return c.json(await connectorStripeAccountRepository(c.env).list({ spaceId, actorUserId: user.id, after: c.req.query("after") }), 200, NO_STORE);
    }
    const id = c.req.param("accountId")!, body = await c.req.json<{ generation?: unknown }>().catch(() => null);
    if (!STRIPE_ACCOUNT_ID.test(id) || !body || typeof body.generation !== "string") {
      return c.json({ error: "Name the inspected Stripe account generation" }, 400);
    }
    await connectorStripeAccountRepository(c.env).remove({ spaceId, actorUserId: user.id, accountId: id, generation: body.generation });
    return c.json({ ok: true }, 200, NO_STORE);
  }));
}
