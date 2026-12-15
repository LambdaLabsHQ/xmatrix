import { directHubMethods } from "@xmatrix/protocol/hub-transport";
import type { Hono } from "hono";
import { CHANNEL_CREATE_KEY_HEADER, CLIENT_COMPATIBILITY_HEADERS } from "@xmatrix/protocol";
import {
  RELAY_V2_BLOB_UPLOAD_CHECKSUM_HEADER,
  RELAY_V2_BLOB_UPLOAD_PART_STATE_HEADER,
} from "@xmatrix/protocol/relay-v2/message-attachment";
import { appOrigins } from "./deployment-origins";
import { appendVary } from "./index-shared";
import type { Env } from "./types";

/** A browser may keep the answer to a preflight this long; Chrome keeps it two hours at most. */
const PREFLIGHT_MAX_AGE_SECONDS = 7200;

const ALLOWED_HEADERS = ["authorization", "content-type", "if-none-match", "range", "x-request-id", CHANNEL_CREATE_KEY_HEADER,
  RELAY_V2_BLOB_UPLOAD_CHECKSUM_HEADER, RELAY_V2_BLOB_UPLOAD_PART_STATE_HEADER,
  ...Object.values(CLIENT_COMPATIBILITY_HEADERS)].join(", ");

const EXPOSED_HEADERS = [
  "content-length", "content-range", "accept-ranges", "content-disposition", "etag", "server-timing",
  "x-xmatrix-attachment-id", "x-xmatrix-attachment-name",
  "x-xmatrix-attachment-version", "x-xmatrix-attachment-size", "x-xmatrix-content-hash",
].join(", ");

/** The app's origin and the route's allowed methods when `request` is one of its direct requests or their preflight. */
function directRequest(request: Request, env: Env): { origin: string; allowedMethods: string } | null {
  const origin = request.headers.get("origin");
  if (!origin) return null;
  const method = request.method === "OPTIONS" ? request.headers.get("access-control-request-method") : request.method;
  let allowed: string[];
  try {
    allowed = appOrigins(env);
  } catch {
    return null;
  }
  if (!allowed.includes(origin)) return null;
  const pathname = new URL(request.url).pathname;
  const methods = directHubMethods(pathname);
  if (!method || !methods.includes(method)) return null;
  return { origin, allowedMethods: methods.join(", ") };
}

/** Answers the app's direct requests across origins; registered before every route, the preflight included. */
export function registerDirectReadCors(app: Hono<{ Bindings: Env }>): void {
  app.use("/api/*", async (context, next) => {
    const direct = directRequest(context.req.raw, context.env);
    if (!direct) return next();
    const { origin } = direct;
    if (context.req.method === "OPTIONS") {
      const headers = new Headers({
        "access-control-allow-origin": origin,
        "access-control-allow-methods": direct.allowedMethods,
        "access-control-allow-headers": ALLOWED_HEADERS,
        "access-control-max-age": String(PREFLIGHT_MAX_AGE_SECONDS),
      });
      appendVary(headers, "Origin, Access-Control-Request-Headers");
      return new Response(null, { status: 204, headers });
    }
    await next();
    // A route may answer with a response whose headers cannot change.
    const response = new Response(context.res.body, context.res);
    response.headers.set("access-control-allow-origin", origin);
    response.headers.set("access-control-expose-headers", EXPOSED_HEADERS);
    appendVary(response.headers, "Origin");
    // The app asks with the browser's default cache mode, which keeps the preflight's answer (a mode that skips
    // the cache makes Chrome repeat the preflight for every request): no direct answer may be kept instead.
    if (!response.headers.has("cache-control")) response.headers.set("cache-control", "no-store");
    context.res = response;
  });
}
