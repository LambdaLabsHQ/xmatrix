import type { Hono } from "hono";
import { CHANNEL_CREATE_KEY_HEADER, CLIENT_COMPATIBILITY_HEADERS } from "@xmatrix/protocol";
import {
  RELAY_V2_BLOB_UPLOAD_CHECKSUM_HEADER,
  RELAY_V2_BLOB_UPLOAD_PART_STATE_HEADER,
} from "@xmatrix/protocol/relay-v2/message-attachment";
import { appOrigins } from "./deployment-origins";
import { appendVary } from "./index-shared";
import type { Env } from "./types";

/**
 * Requests the Web app makes straight to the Hub, as it already opens live
 * page sessions and signs in, instead of through its own Worker: a page's
 * text, margin, sections and Automations, a conversation's history,
 * the ticket a page's live session opens with, and the body of a file it
 * uploads (the Web's Worker reads a whole request before answering it, so a
 * file sent through it shows no progress while it is re-sent). Only the app's own origin
 * is answered, with a bearer token and the client identity in headers and
 * never a cookie, so this widens no access: each route still authorizes the
 * bearer exactly as it does through the Web.
 */
const DIRECT_ROUTES: ReadonlyArray<{ method: "GET" | "HEAD" | "POST" | "PUT" | "PATCH"; path: RegExp }> = [
  // Startup & navigation bootstrap reads (skip Web Worker proxy hop).
  { method: "GET", path: /^\/api\/auth\/me$/u },
  { method: "GET", path: /^\/api\/spaces$/u },
  { method: "GET", path: /^\/api\/channels\/page$/u },
  { method: "POST", path: /^\/api\/secret-requests\/status$/u },
  { method: "POST", path: /^\/api\/channels\/resolve$/u },
  { method: "POST", path: /^\/api\/channels\/open$/u },
  { method: "POST", path: /^\/api\/channels\/tails$/u },
  { method: "POST", path: /^\/api\/channels$/u },
  { method: "GET", path: /^\/api\/shared-memory$/u },
  { method: "GET", path: /^\/api\/machine-daemons$/u },
  { method: "GET", path: /^\/api\/workspaces$/u },
  { method: "GET", path: /^\/api\/observable\/events$/u },
  { method: "GET", path: /^\/api\/spaces\/[^/]+\/channel-view-preference$/u },
  { method: "GET", path: /^\/api\/spaces\/[^/]+\/locale-preference$/u },
  { method: "GET", path: /^\/api\/spaces\/[^/]+\/agent-registrations$/u },
  { method: "GET", path: /^\/api\/spaces\/[^/]+\/launch-targets$/u },
  { method: "GET", path: /^\/api\/spaces\/[^/]+\/billing$/u },
  { method: "GET", path: /^\/api\/spaces\/[^/]+\/app-connections$/u },
  { method: "GET", path: /^\/api\/spaces\/[^/]+\/norn-requests(?:\/[^/]+)?$/u },
  { method: "GET", path: /^\/api\/spaces\/[^/]+\/norn-programs\/[^/]+$/u },
  { method: "GET", path: /^\/api\/spaces\/[^/]+\/channel-transfers$/u },
  { method: "GET", path: /^\/api\/channels\/[^/]+\/cross-space-read-grants\/pending$/u },
  { method: "GET", path: /^\/api\/channels\/[^/]+\/connector-action-requests$/u },
  { method: "GET", path: /^\/api\/channels\/[^/]+\/evaluation-traces$/u },
  { method: "GET", path: /^\/api\/channels\/[^/]+\/memory-cursor-trail$/u },
  { method: "POST", path: /^\/api\/channels\/[^/]+\/agent-launches\/query$/u },
  { method: "POST", path: /^\/api\/channels\/[^/]+\/read$/u },
  // Pages, timeline history, faces & live tickets.
  { method: "GET", path: /^\/api\/spaces\/[^/]+\/pages$/u },
  { method: "GET", path: /^\/api\/spaces\/[^/]+\/pages\/recent-changes$/u },
  { method: "GET", path: /^\/api\/spaces\/[^/]+\/pages\/overview\/dream$/u },
  { method: "GET", path: /^\/api\/spaces\/[^/]+\/pages\/[^/]+$/u },
  { method: "GET", path: /^\/api\/spaces\/[^/]+\/pages\/[^/]+\/(?:awareness|blame|automations|suggestions|read|comments|programs|recent-changes)$/u },
  { method: "GET", path: /^\/api\/spaces\/[^/]+\/pages\/[^/]+\/revisions\/[0-9]+\/moment$/u },
  { method: "GET", path: /^\/api\/spaces\/[^/]+\/page-links(?:\/agents)?$/u },
  { method: "GET", path: /^\/api\/spaces\/[^/]+\/faces$/u },
  { method: "GET", path: /^\/api\/channels\/[^/]+\/history$/u },
  { method: "GET", path: /^\/api\/channels\/[^/]+\/outline$/u },
  { method: "GET", path: /^\/api\/channels\/[^/]+\/messages\/[^/]+\/revisions$/u },
  { method: "GET", path: /^\/api\/channels\/[^/]+\/messages\/[^/]+\/settled-ops$/u },
  { method: "GET", path: /^\/api\/channels\/[^/]+\/messages\/[^/]+\/connector-result$/u },
  { method: "POST", path: /^\/api\/channels\/[^/]+\/connector-results\/query$/u },
  { method: "POST", path: /^\/api\/channels\/[^/]+\/messages$/u },
  { method: "POST", path: /^\/api\/relay-v2\/message-attachments\/product-media$/u },
  { method: "POST", path: /^\/api\/relay-v2\/message-attachments\/product-media\/stream-ticket$/u },
  { method: "GET", path: /^\/api\/relay-v2\/message-attachments\/product-media\/stream$/u },
  { method: "HEAD", path: /^\/api\/relay-v2\/message-attachments\/product-media\/stream$/u },
  // The edge must see the person's own connection to tell the regime of where they are.
  { method: "GET", path: /^\/api\/me\/diagnostics$/u },
  { method: "POST", path: /^\/api\/channels\/[^/]+\/page-edits\/query$/u },
  // A ticket names no more than the bearer's own access, and lapses unused within a minute.
  { method: "POST", path: /^\/api\/spaces\/[^/]+\/pages\/[^/]+\/live$/u },
  { method: "POST", path: /^\/api\/channels\/[^/]+\/blocks\/[^/]+\/yjs$/u },
  // Direct collaborative block edits skip the Web Worker proxy hop for instant diff wake-up.
  { method: "PATCH", path: /^\/api\/channels\/[^/]+\/messages\/[^/]+$/u },
  // Direct Codex Voice preference, status, and signaling actions (skip Web Worker proxy hop).
  { method: "GET", path: /^\/api\/me\/codex-voice$/u },
  { method: "PUT", path: /^\/api\/me\/codex-voice$/u },
  { method: "GET", path: /^\/api\/spaces\/[^/]+\/voice\/codex\/status$/u },
  { method: "POST", path: /^\/api\/spaces\/[^/]+\/voice\/codex\/actions$/u },
  { method: "GET", path: /^\/api\/spaces\/[^/]+\/voice\/codex\/actions\/[^/]+$/u },
  // Direct upload control & byte paths (skip Web Worker proxy hop on intents, multipart, parts, complete, and ref commits).
  { method: "POST", path: /^\/api\/relay-v2\/private-r2\/upload-intents$/u },
  { method: "POST", path: /^\/api\/relay-v2\/private-r2\/blob-refs$/u },
  { method: "PUT", path: /^\/api\/relay-v2\/private-r2\/uploads\/[^/]+\/scope\/[^/]+$/u },
  { method: "POST", path: /^\/api\/relay-v2\/private-r2\/uploads\/[^/]+\/multipart\/scope\/[^/]+$/u },
  { method: "PUT", path: /^\/api\/relay-v2\/private-r2\/uploads\/[^/]+\/multipart\/parts\/[1-9][0-9]*\/scope\/[^/]+$/u },
  { method: "POST", path: /^\/api\/relay-v2\/private-r2\/uploads\/[^/]+\/multipart\/complete\/scope\/[^/]+$/u },
];

/** A browser may keep the answer to a preflight this long; Chrome keeps it two hours at most. */
const PREFLIGHT_MAX_AGE_SECONDS = 7200;

const ALLOWED_HEADERS = ["authorization", "content-type", "if-none-match", "range", "x-request-id", CHANNEL_CREATE_KEY_HEADER,
  RELAY_V2_BLOB_UPLOAD_CHECKSUM_HEADER, RELAY_V2_BLOB_UPLOAD_PART_STATE_HEADER,
  ...Object.values(CLIENT_COMPATIBILITY_HEADERS)].join(", ");

const EXPOSED_HEADERS = [
  "content-length", "content-range", "accept-ranges", "content-disposition", "etag",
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
  const matched = DIRECT_ROUTES.filter((item) => item.path.test(pathname));
  if (!matched.some((item) => item.method === method)) return null;
  const allowedMethods = Array.from(new Set(matched.map((item) => item.method))).join(", ");
  return { origin, allowedMethods };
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
