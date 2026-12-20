import { fetchEdgeHub } from "../../edge-hub-proxy.mjs";

const MAX_ENGAGEMENT_BODY_BYTES = 4 * 1024;
const PUBLIC_ID_RE = /^[a-z0-9]{12}$/u;

function normalizeKind(raw) {
  if (raw === "p" || raw === "page") return "p";
  if (raw === "f" || raw === "channel") return "f";
  return null;
}

/**
 * Same-origin Worker proxy for public page engagement:
 * - `GET /api/public/engagement?kind=p|f&publicId=<id>`
 * - `POST /api/public/engagement/{react|vote|comments}` (with `{ kind, publicId, ... }` JSON body)
 *
 * Never forwards auth cookies; forwards only JSON body + client IP/UA headers for
 * privacy-preserving SHA-256 deduplication on the Hub.
 */
export async function handlePublicEngagementRoute(request, url, action, env = {}, options = {}) {
  const method = request.method.toUpperCase();
  if (!action && method !== "GET") {
    return new Response(null, { status: 405, headers: { allow: "GET" } });
  }
  if (action && method !== "POST") {
    return new Response(null, { status: 405, headers: { allow: "POST" } });
  }
  const rawHub = typeof env?.XMATRIX_HUB_ORIGIN === "string" ? env.XMATRIX_HUB_ORIGIN.trim() : "";
  if (!rawHub) {
    return Response.json({ error: "Hub origin unavailable" }, { status: 503, headers: { "cache-control": "private, no-store" } });
  }

  let kind;
  let publicId;
  let body;
  if (method === "GET") {
    kind = normalizeKind(url.searchParams.get("kind"));
    publicId = (url.searchParams.get("publicId") ?? "").trim().toLowerCase();
  } else {
    const text = await request.text();
    if (text.length > MAX_ENGAGEMENT_BODY_BYTES) {
      return Response.json({ error: "Payload too large" }, { status: 413, headers: { "cache-control": "private, no-store" } });
    }
    let parsed;
    try {
      parsed = JSON.parse(text);
    } catch {
      return Response.json({ error: "Invalid JSON" }, { status: 400, headers: { "cache-control": "private, no-store" } });
    }
    kind = normalizeKind(parsed?.kind);
    publicId = typeof parsed?.publicId === "string" ? parsed.publicId.trim().toLowerCase() : "";
    body = text;
  }

  if (!kind || !PUBLIC_ID_RE.test(publicId)) {
    return Response.json({ error: "Invalid public target" }, { status: 400, headers: { "cache-control": "private, no-store" } });
  }

  const hubPath = action
    ? `/api/public/engagement/${kind}/${encodeURIComponent(publicId)}/${action}`
    : `/api/public/engagement/${kind}/${encodeURIComponent(publicId)}`;
  const targetUrl = new URL(hubPath, rawHub).href;

  const headers = new Headers({ accept: "application/json" });
  if (method === "POST") headers.set("content-type", "application/json; charset=utf-8");
  const clientIp = request.headers.get("cf-connecting-ip") || request.headers.get("x-forwarded-for");
  if (clientIp) headers.set("x-forwarded-for", clientIp);
  const ua = request.headers.get("user-agent");
  if (ua) headers.set("user-agent", ua);

  try {
    const hop = await fetchEdgeHub(
      env,
      targetUrl,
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
