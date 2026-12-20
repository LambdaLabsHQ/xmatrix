import { fetchEdgeHub } from "../../edge-hub-proxy.mjs";

const PUBLIC_ENGAGEMENT_PATH_RE = /^\/api\/public\/engagement\/(p|f)\/([a-z0-9]{12})(?:\/(react|vote|comments))?$/u;
const MAX_ENGAGEMENT_BODY_BYTES = 4 * 1024;

/**
 * Same-origin Worker proxy for public page engagement (`/api/public/engagement/*`).
 * Never forwards auth cookies; forwards only JSON body + client IP/UA headers for
 * privacy-preserving SHA-256 deduplication on the Hub.
 */
export async function tryHandlePublicEngagementRoute(request, url, env = {}, options = {}) {
  const match = PUBLIC_ENGAGEMENT_PATH_RE.exec(url.pathname);
  if (!match) return null;
  const action = match[3] ?? null;
  const method = request.method.toUpperCase();
  if (!action && method !== "GET") {
    return new Response(null, { status: 405, headers: { allow: "GET" } });
  }
  if (action && method !== "POST") {
    return new Response(null, { status: 405, headers: { allow: "POST" } });
  }
  const hubOrigin = typeof env?.XMATRIX_HUB_ORIGIN === "string" && env.XMATRIX_HUB_ORIGIN.trim()
    ? env.XMATRIX_HUB_ORIGIN.trim().replace(/\/+$/u, "")
    : "";
  if (!hubOrigin) {
    return Response.json({ error: "Hub origin unavailable" }, { status: 503, headers: { "cache-control": "private, no-store" } });
  }

  let body;
  if (method === "POST") {
    const text = await request.text();
    if (text.length > MAX_ENGAGEMENT_BODY_BYTES) {
      return Response.json({ error: "Payload too large" }, { status: 413, headers: { "cache-control": "private, no-store" } });
    }
    body = text;
  }

  const headers = new Headers({ accept: "application/json" });
  if (method === "POST") headers.set("content-type", "application/json; charset=utf-8");
  const clientIp = request.headers.get("cf-connecting-ip") || request.headers.get("x-forwarded-for");
  if (clientIp) headers.set("x-forwarded-for", clientIp);
  const ua = request.headers.get("user-agent");
  if (ua) headers.set("user-agent", ua);

  try {
    const hop = await fetchEdgeHub(
      env,
      `${hubOrigin}${url.pathname}`,
      { method, headers, ...(body !== undefined ? { body } : {}) },
      { fetch: options.fetch ?? fetch },
    );
    const respHeaders = new Headers(hop.response.headers);
    respHeaders.set("cache-control", "private, no-store");
    return new Response(hop.response.body, { status: hop.response.status, headers: respHeaders });
  } catch {
    return Response.json({ error: "Engagement unavailable" }, { status: 502, headers: { "cache-control": "private, no-store" } });
  }
}
