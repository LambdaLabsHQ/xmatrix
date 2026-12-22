import { ControlError } from "@xmatrix/db";
import type { Context, Hono } from "hono";
import type { ContentfulStatusCode } from "hono/utils/http-status";
import { messageMutationActor, requireAgentRunChannelDelegation } from "./agent-run-channel-delegation";
import type { AgentRunPrincipal, AuthUser } from "./auth";
import type { MachineDaemonPrincipal } from "./connections/machine-daemon/auth";
import {
  readBoundedRequestBody,
  requestErrorResponse,
  requireAdmin,
  requireAuth,
  requireHumanAuth,
  requireLiveAgentRun,
  requireMachineDaemonAuth,
} from "./index-shared";
import { privateRouteResponse } from "./private-route-response";
import { authorityFailure, runPrincipalOf, type RunPrincipal } from "./run-principal";
import type { Env } from "./types";

export type HubApp = Hono<{ Bindings: Env }>;
export type HubContext<P extends string = string> = Context<{ Bindings: Env }, P>;
type HubMethod = "get" | "post" | "put" | "patch" | "delete";

export const NO_STORE = { "cache-control": "no-store" } as const;
export const PRIVATE_NO_STORE = { "cache-control": "private, no-store" } as const;
export const PUBLIC_HISTORY_HEADERS = {
  "cache-control": "private, no-store",
  "x-robots-tag": "noindex, nofollow",
} as const;

export function waitUntilSafe(c: HubContext, task: Promise<unknown>): void {
  const guarded = task.then(() => undefined, () => undefined);
  try {
    if (typeof c.executionCtx?.waitUntil === "function") {
      c.executionCtx.waitUntil(guarded);
      return;
    }
  } catch { /* no ExecutionContext outside Workers */ }
  void guarded;
}

export async function waitUntilOrAwait(c: HubContext, task: Promise<unknown>): Promise<void> {
  try { c.executionCtx.waitUntil(task); }
  catch { await task; }
}

export async function readJsonObject(c: HubContext): Promise<Record<string, unknown>> {
  return (await readJsonObjectOrNull(c)) ?? {};
}

export async function readJsonObjectOrNull(c: HubContext): Promise<Record<string, unknown> | null> {
  return plainObject(await c.req.json().catch(() => null)) ?? null;
}

type BoundedJsonResult =
  | { readonly ok: true; readonly body: Record<string, unknown> }
  | { readonly ok: false; readonly reason: "too_large" | "invalid" };

export async function readBoundedJsonObject(request: Request, maxBytes: number): Promise<BoundedJsonResult> {
  const bytes = await readBoundedRequestBody(request, maxBytes);
  if (!bytes) return { ok: false, reason: "too_large" };
  try {
    const parsed = plainObject(JSON.parse(new TextDecoder().decode(bytes)));
    if (parsed) return { ok: true, body: parsed };
  } catch { /* handled below */ }
  return { ok: false, reason: "invalid" };
}

export function trimmedString(value: unknown, maxLength?: number): string | undefined {
  if (typeof value !== "string") return undefined;
  const trimmed = value.trim();
  if (!trimmed || (maxLength !== undefined && trimmed.length > maxLength)) return undefined;
  return trimmed;
}

export function stringList(value: unknown): string[] {
  return Array.isArray(value) ? value.filter((item): item is string => typeof item === "string") : [];
}

export function integerValue(value: unknown): number {
  return typeof value === "number" ? value : typeof value === "string" ? Number(value) : Number.NaN;
}

export function optionalPositiveInt(value: unknown, max?: number): number | undefined {
  const parsed = typeof value === "number"
    ? value
    : typeof value === "string" && /^\d+$/u.test(value.trim())
      ? Number.parseInt(value.trim(), 10)
      : Number.NaN;
  if (!Number.isSafeInteger(parsed) || parsed < 1) return undefined;
  return max !== undefined ? Math.min(parsed, max) : parsed;
}

export function plainObject(value: unknown): Record<string, unknown> | undefined {
  return value && typeof value === "object" && !Array.isArray(value) ? (value as Record<string, unknown>) : undefined;
}

export function ownerUserIdOf(user: AuthUser): string {
  return user.agentRun?.ownerUserId || user.id;
}

export type ReadPrincipal =
  | { readonly kind: "agent"; readonly id: string; readonly agentSpaceId: string }
  | { readonly kind: "user"; readonly id: string };

export function readPrincipalOf(user: AuthUser): ReadPrincipal {
  return user.agentRun
    ? { kind: "agent", id: user.agentRun.agentId, agentSpaceId: user.agentRun.spaceId }
    : { kind: "user", id: user.id };
}

export function wsTicketHeaders(c: HubContext, prefix: string, errorMessage: string, ticketHeader: string): Headers | Response {
  const protocol = c.req.header("sec-websocket-protocol")?.split(",")[0]?.trim() ?? "";
  if (c.req.header("Upgrade") !== "websocket" || !protocol.startsWith(prefix)) return c.json({ error: errorMessage }, 426);
  const headers = new Headers(c.req.raw.headers);
  headers.set(ticketHeader, protocol.slice(prefix.length));
  return headers;
}

export type ChannelMutationActor = Exclude<Awaited<ReturnType<typeof messageMutationActor>>, Response>;

export function actorProfileFields(user: AuthUser): { email?: string; name?: string; avatarUrl?: string } {
  return {
    ...(user.email ? { email: user.email } : {}),
    ...(user.name ? { name: user.name } : {}),
    ...(user.avatarUrl ? { avatarUrl: user.avatarUrl } : {}),
  };
}

type HumanForbiddenAuth = {
  readonly kind: "human";
  readonly forbidden: string | Record<string, unknown>;
  readonly status?: ContentfulStatusCode;
  readonly headers?: Record<string, string>;
};

type AgentRouteAuth = {
  readonly kind: "agent";
  readonly forbidden: string | Record<string, unknown>;
  readonly requireInstance?: boolean;
  readonly delegate?: boolean;
  readonly live?: boolean;
  readonly headers?: Record<string, string>;
};

type HubAuthSpec =
  | "none"
  | "any"
  | "human"
  | "principal"
  | "channel-actor"
  | "machine"
  | "admin"
  | HumanForbiddenAuth
  | AgentRouteAuth;

type HubErrorMode =
  | "json"
  | "authority"
  | "private"
  | ((c: HubContext, error: unknown) => Response);

interface HubRouteDefaults {
  readonly errors?: HubErrorMode;
  readonly headers?: Record<string, string>;
  readonly status?: ContentfulStatusCode;
  readonly authenticate?: typeof requireAuth;
}

interface HubRouteOptions<A extends HubAuthSpec = "none"> extends HubRouteDefaults {
  readonly auth?: A;
}

type HubRouteInput<P extends string, A extends HubAuthSpec> =
  A extends "any" | "human" | HumanForbiddenAuth
    ? { readonly c: HubContext<P>; readonly user: AuthUser }
    : A extends "principal"
      ? { readonly c: HubContext<P>; readonly user: AuthUser; readonly principal: RunPrincipal }
      : A extends "channel-actor"
        ? { readonly c: HubContext<P>; readonly user: AuthUser; readonly channelId: string; readonly actor: ChannelMutationActor }
        : A extends AgentRouteAuth
          ? { readonly c: HubContext<P>; readonly user: AuthUser; readonly run: AgentRunPrincipal }
          : A extends "machine"
            ? { readonly c: HubContext<P>; readonly principal: MachineDaemonPrincipal }
            : { readonly c: HubContext<P> };

type HubRouteRegistrar = <P extends string, A extends HubAuthSpec = "none">(
  path: P,
  options: HubRouteOptions<A>,
  handler: (input: HubRouteInput<P, A>) => Promise<unknown> | unknown,
) => void;

function controlErrorDetail(error: unknown): Record<string, unknown> | undefined {
  if (!(error instanceof ControlError)) return undefined;
  const detail = (error as { detail?: unknown }).detail;
  return detail && typeof detail === "object" && !Array.isArray(detail)
    ? (detail as Record<string, unknown>)
    : undefined;
}

function forbiddenResponse(
  c: HubContext,
  forbidden: string | Record<string, unknown>,
  status: ContentfulStatusCode,
  headers?: Record<string, string>,
): Response {
  return c.json(typeof forbidden === "string" ? { error: forbidden } : forbidden, status, headers);
}

async function resolveRouteInput<P extends string, A extends HubAuthSpec>(
  c: HubContext<P>,
  auth: A,
  authenticate: typeof requireAuth,
): Promise<{ readonly ok: true; readonly input: HubRouteInput<P, A> } | { readonly ok: false; readonly response: Response }> {
  if (auth === "none") return { ok: true, input: { c } as HubRouteInput<P, A> };
  if (auth === "admin") {
    requireAdmin(c.req.raw, c.env);
    return { ok: true, input: { c } as HubRouteInput<P, A> };
  }
  if (auth === "machine") {
    return { ok: true, input: { c, principal: await requireMachineDaemonAuth(c.req.raw, c.env) } as HubRouteInput<P, A> };
  }
  const user = await authenticate(c.req.raw, c.env);
  if (auth === "any") return { ok: true, input: { c, user } as HubRouteInput<P, A> };
  if (auth === "human") return { ok: true, input: { c, user: requireHumanAuth(user) } as HubRouteInput<P, A> };
  if (auth === "principal") return { ok: true, input: { c, user, principal: runPrincipalOf(user) } as HubRouteInput<P, A> };
  if (auth === "channel-actor") {
    const channelId = c.req.param("channelId") ?? "";
    if (!channelId) {
      return { ok: false, response: c.json({ error: "channelId is required", code: "invalid_request" }, 400) };
    }
    const actor = await messageMutationActor(c.env, user, channelId);
    if (actor instanceof Response) return { ok: false, response: actor };
    return { ok: true, input: { c, user, channelId, actor } as HubRouteInput<P, A> };
  }
  if (auth.kind === "human") {
    if (user.agentRun) {
      return { ok: false, response: forbiddenResponse(c, auth.forbidden, auth.status ?? 403, auth.headers) };
    }
    return { ok: true, input: { c, user: requireHumanAuth(user) } as HubRouteInput<P, A> };
  }
  const run = user.agentRun;
  if (!run || (auth.requireInstance && !run.instanceId)) {
    return { ok: false, response: forbiddenResponse(c, auth.forbidden, 403, auth.headers) };
  }
  if (auth.live) await requireLiveAgentRun(c.env, user);
  if (auth.delegate) await requireAgentRunChannelDelegation(c.env, run, []);
  return { ok: true, input: { c, user, run } as HubRouteInput<P, A> };
}

export function withHubRoute<P extends string, A extends HubAuthSpec = "none">(
  options: HubRouteOptions<A>,
  handler: (input: HubRouteInput<P, A>) => Promise<unknown> | unknown,
): (c: HubContext<P>) => Promise<Response> {
  const auth = (options.auth ?? "none") as A;
  const errorMode: HubErrorMode = options.errors ?? "json";
  const headers = options.headers;
  const status: ContentfulStatusCode = options.status ?? 200;
  const authenticate = options.authenticate ?? requireAuth;

  const execute = async (c: HubContext<P>): Promise<Response> => {
    const resolved = await resolveRouteInput(c, auth, authenticate);
    if (!resolved.ok) return resolved.response;
    const result = await handler(resolved.input);
    return result instanceof Response ? result : c.json(result as Record<string, unknown>, status, headers);
  };

  if (errorMode === "private") return (c) => privateRouteResponse(c, () => execute(c));
  return async (c) => {
    try { return await execute(c); }
    catch (error) {
      if (typeof errorMode === "function") return errorMode(c, error);
      return errorMode === "authority"
        ? authorityFailure(c, error, controlErrorDetail(error))
        : requestErrorResponse(c, error);
    }
  };
}

export function hubRouter(app: HubApp, defaults: HubRouteDefaults = {}): Record<HubMethod, HubRouteRegistrar> {
  const bind = (method: HubMethod): HubRouteRegistrar => (path, options, handler) => {
    app[method](path, withHubRoute({
      ...defaults,
      ...options,
      headers: options.headers ?? defaults.headers,
      errors: options.errors ?? defaults.errors,
      status: options.status ?? defaults.status,
      authenticate: options.authenticate ?? defaults.authenticate,
    }, handler));
  };
  return { get: bind("get"), post: bind("post"), put: bind("put"), patch: bind("patch"), delete: bind("delete") };
}
