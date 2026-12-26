import { sha256Hex } from "@xmatrix/protocol";
import type { Hono } from "hono";
import { admitAttempt, loginEmailAttemptLimits, type AttemptLimit } from "./auth-attempt-limit";
import { relayRuntimeLocationHint } from "./relay-authority-locator";
import {
  claimAllowanceOnce,
  releaseAllowanceClaim,
  takeAllowance,
  type AllowanceClass,
} from "./request-allowance";
import type { Env } from "./types";

/**
 * What a request is counted against (limits in request-allowance.ts).
 *
 * - `credential`: a request carrying a bearer credential, counted per credential.
 *   Keying on the credential itself, not on an id read from it, means nobody
 *   can spend someone else's allowance without holding their token.
 * - `anonymous`: everything else, counted per client IP.
 * - `human_connect`: a Human socket's sign-in, counted per verified user, so a
 *   client redialling in a loop is refused before it costs a presence fanout.
 * - `jev_evaluate`: an admitted evaluation, counted per owning Human and Space.
 * - `search_rerank`: a search's Jev reordering, counted per signed-in Human.
 */
export type RateLimitClass = AllowanceClass;

/**
 * Allowances on work the operator pays a provider for. They bound spend, not
 * traffic, so they are refused whatever `RATE_LIMIT_ENFORCED` says.
 */
const ALWAYS_ENFORCED: ReadonlySet<RateLimitClass> = new Set([
  "jev_evaluate",
  "search_rerank",
  "doc_ai",
  "doc_ai_setup",
]);

type AllowanceEnv = Pick<Env, "RELAY_REQUEST_ALLOWANCE" | "RATE_LIMIT_ENFORCED" | "XMATRIX_RUNTIME_LOCATION_HINT">;

/**
 * Seconds `key` must wait before one more request; 0 when it is admitted.
 *
 * Over the limit is always logged. It is refused when `RATE_LIMIT_ENFORCED`
 * is "true", or always for a provider allowance (`ALWAYS_ENFORCED`); any
 * other value only measures the limit against real traffic. A missing
 * binding admits everything.
 */
export async function requestWait(
  env: AllowanceEnv,
  rateClass: RateLimitClass,
  key: string,
  detail: Record<string, string> = {},
): Promise<number> {
  if (!env.RELAY_REQUEST_ALLOWANCE) return 0;
  const locationHint = relayRuntimeLocationHint(env.XMATRIX_RUNTIME_LOCATION_HINT);
  const wait = await takeAllowance(
    env.RELAY_REQUEST_ALLOWANCE,
    rateClass,
    key,
    locationHint ? { locationHint } : undefined,
  );
  if (wait === 0) return 0;
  const enforced = ALWAYS_ENFORCED.has(rateClass) || env.RATE_LIMIT_ENFORCED === "true";
  console.warn("xMatrix rate limit exceeded", { rateClass, enforced, ...detail });
  return enforced ? wait : 0;
}

/** Whether one more request for `key` is admitted. */
export async function admitRequest(
  env: AllowanceEnv,
  rateClass: RateLimitClass,
  key: string,
  detail: Record<string, string> = {},
): Promise<boolean> {
  return await requestWait(env, rateClass, key, detail) === 0;
}

/** Atomically claims a single-flight key within `(scope, shardKey)` across Worker isolates (no-op true when unbound). */
export async function claimRequestOnce(
  env: AllowanceEnv,
  scope: string,
  shardKey: string,
  claimKey: string,
  ttlMs = 15 * 60_000,
): Promise<boolean> {
  if (!env.RELAY_REQUEST_ALLOWANCE) return true;
  const locationHint = relayRuntimeLocationHint(env.XMATRIX_RUNTIME_LOCATION_HINT);
  return claimAllowanceOnce(
    env.RELAY_REQUEST_ALLOWANCE,
    scope,
    shardKey,
    claimKey,
    ttlMs,
    locationHint ? { locationHint } : undefined,
  );
}

/** Releases a previously acquired single-flight claim (best-effort). */
export async function releaseRequestClaim(
  env: AllowanceEnv,
  scope: string,
  shardKey: string,
  claimKey: string,
): Promise<void> {
  if (!env.RELAY_REQUEST_ALLOWANCE) return;
  const locationHint = relayRuntimeLocationHint(env.XMATRIX_RUNTIME_LOCATION_HINT);
  await releaseAllowanceClaim(
    env.RELAY_REQUEST_ALLOWANCE,
    scope,
    shardKey,
    claimKey,
    locationHint ? { locationHint } : undefined,
  );
}

/** Seconds a refused caller is told to wait when the refusal names no shorter wait. */
export const RATE_LIMIT_RETRY_AFTER_SECONDS = 60;

export function rateLimitedResponse(retryAfterSeconds = RATE_LIMIT_RETRY_AFTER_SECONDS): Response {
  return Response.json(
    { error: "Too many requests. Try again shortly.", code: "rate_limited", retryable: true },
    { status: 429, headers: { "Retry-After": String(retryAfterSeconds) } },
  );
}

/** One-way, so the limiter's key space never holds a usable credential. */
async function credentialKey(credential: string): Promise<string> {
  return (await sha256Hex(credential)).slice(0, 32);
}

function bearerCredential(request: Request): string | undefined {
  const header = request.headers.get("Authorization")?.trim();
  if (!header?.toLowerCase().startsWith("bearer ")) return undefined;
  return header.slice(7).trim() || undefined;
}

/**
 * Who an anonymous request is counted as. A subrequest from one of our own
 * Workers arrives from a Cloudflare address shared by every user it serves,
 * so it is not counted per IP. Cloudflare sets `CF-Worker` to the calling
 * Worker's zone, and a Worker cannot set it for a zone that is not its own.
 */
function anonymousKey(request: Request): string | undefined {
  const worker = request.headers.get("CF-Worker");
  const host = new URL(request.url).hostname;
  if (worker && (host === worker || host.endsWith(`.${worker}`))) return undefined;
  return request.headers.get("CF-Connecting-IP") ?? undefined;
}

/**
 * Sign-in endpoints whose allowance per client IP is a security limit rather
 * than a measured one: it is always enforced, whatever RATE_LIMIT_ENFORCED
 * says, and counted exactly (auth-attempt-limit.ts).
 */
export const AUTH_ROUTE_ATTEMPTS: Readonly<Record<string, number>> = {
  "/api/auth/oauth2/register": 10,
  "/api/auth/sign-in/email": 5,
  "/api/auth/request-password-reset": 3,
  "/api/auth/email-otp/send-verification-otp": 3,
  // Each code allows three guesses before it is spent; this bounds one client's guesses across addresses.
  "/api/auth/sign-in/email-otp": 10,
  "/api/auth/passkey/verify-authentication": 10,
  // The plugin also locks an account after 10 wrong codes; this bounds one client across accounts.
  "/api/auth/two-factor/verify-totp": 10,
  "/api/auth/two-factor/verify-backup-code": 5,
};

/**
 * A refusal when a limited sign-in endpoint's client is over its allowance. A
 * request with no client IP is one of our own Workers' or a local test's and
 * is not counted.
 */
async function admitAuthRoute(env: Env, request: Request, path: string): Promise<Response | undefined> {
  const max = request.method === "POST" ? AUTH_ROUTE_ATTEMPTS[path] : undefined;
  if (!max) return undefined;
  const key = anonymousKey(request);
  if (!key) {
    // Only our own Workers and local tests should arrive here; anything else
    // is a client this limit fails to count.
    console.warn("xMatrix auth request not counted", { path, connectingIp: request.headers.has("CF-Connecting-IP"),
      worker: request.headers.get("CF-Worker") ?? "" });
    return undefined;
  }
  const limits = [{ key: `${path}:${await sha256Hex(key)}`, max }, ...await addressedLoginEmailLimits(request, path)];
  if (await admitAttempt(env, limits)) return undefined;
  console.warn("xMatrix rate limit exceeded", { rateClass: "auth_route", enforced: true, path });
  return rateLimitedResponse();
}

/**
 * A login code asked for straight from the sign-in library is charged to its
 * address like one asked for through the Hub's own login route, so the two
 * routes share one allowance per address.
 */
async function addressedLoginEmailLimits(request: Request, path: string): Promise<AttemptLimit[]> {
  if (path !== "/api/auth/email-otp/send-verification-otp") return [];
  const body = (await request.clone().json().catch(() => null)) as { email?: unknown } | null;
  return typeof body?.email === "string" && body.email.trim() ? loginEmailAttemptLimits(body.email) : [];
}

/**
 * Refuse a caller over its allowance before the request reaches any route,
 * and so before it can cost a database round trip.
 */
export function registerRequestRateLimit(app: Hono<{ Bindings: Env }>): void {
  app.use("*", async (context, next) => {
    const request = context.req.raw;
    const path = new URL(request.url).pathname;
    const credential = bearerCredential(request);
    const wait = credential
      ? await requestWait(context.env, "credential", await credentialKey(credential), { path })
      : await anonymousWait(context.env, request, path);
    if (wait > 0) return rateLimitedResponse(wait);
    return await admitAuthRoute(context.env, request, path) ?? next();
  });
}

async function anonymousWait(env: Env, request: Request, path: string): Promise<number> {
  const key = anonymousKey(request);
  return key ? requestWait(env, "anonymous", key, { path }) : 0;
}
