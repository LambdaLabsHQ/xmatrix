import { HUB_ROUTES, HUMAN_AVATAR_MAX_BYTES, humanAvatarMimeType } from "@xmatrix/protocol";
import { proxyXMatrixRequest } from "./hub-proxy.mjs";

const ALLOWED_AVATAR_HOSTS = new Set(["lh3.googleusercontent.com"]);
const MAX_AVATAR_BYTES = 1024 * 1024;

function parseAllowedAvatarUrl(rawUrl) {
  if (!rawUrl) return undefined;
  try {
    const url = new URL(rawUrl);
    if (url.protocol !== "https:" || !ALLOWED_AVATAR_HOSTS.has(url.hostname)) {
      return undefined;
    }
    return url;
  } catch {
    return undefined;
  }
}

async function fetchAllowedAvatar(url, fetchImpl) {
  let current = url;
  for (let redirects = 0; redirects < 3; redirects += 1) {
    const response = await fetchImpl(current, {
      headers: {
        accept: "image/avif,image/webp,image/png,image/jpeg,image/*;q=0.8",
      },
      redirect: "manual",
    });
    if (response.status < 300 || response.status >= 400) {
      return response;
    }
    const location = response.headers.get("location");
    if (!location) return undefined;
    const next = parseAllowedAvatarUrl(new URL(location, current).toString());
    if (!next) return undefined;
    current = next;
  }
  return undefined;
}

export async function handleAvatarProxyRoute(request, url, options = {}) {
  if (request.method.toUpperCase() !== "GET") {
    return Response.json({ error: "Method not allowed" }, { status: 405 });
  }
  const fetchImpl = options.fetch ?? globalThis.fetch;
  const rawUrl = url.searchParams.get("url");
  const avatarUrl = parseAllowedAvatarUrl(rawUrl);
  if (!avatarUrl) {
    return Response.json({ error: "Unsupported avatar URL" }, { status: 400 });
  }

  const response = await fetchAllowedAvatar(avatarUrl, fetchImpl);
  if (!response || !response.ok) {
    return Response.json({ error: "Avatar unavailable" }, { status: 502 });
  }

  const contentType = response.headers.get("content-type")?.split(";")[0]?.trim().toLowerCase();
  if (!contentType?.startsWith("image/") || contentType === "image/svg+xml") {
    return Response.json({ error: "Unsupported avatar content type" }, { status: 415 });
  }

  const contentLength = Number(response.headers.get("content-length") || "0");
  if (contentLength > MAX_AVATAR_BYTES) {
    return Response.json({ error: "Avatar too large" }, { status: 413 });
  }

  const body = await response.arrayBuffer();
  if (body.byteLength > MAX_AVATAR_BYTES) {
    return Response.json({ error: "Avatar too large" }, { status: 413 });
  }

  return new Response(body, {
    headers: {
      "content-type": contentType,
      "cache-control": "public, max-age=86400, stale-while-revalidate=604800",
    },
  });
}

export async function handleMeAvatarRoute(request, options = {}) {
  const method = request.method.toUpperCase();
  if (method === "POST") {
    const mimeType = humanAvatarMimeType(request.headers.get("content-type"));
    if (!mimeType) {
      return Response.json(
        { code: "avatar_type_unsupported", message: "Upload a PNG, JPEG, or WebP image" },
        { status: 415 },
      );
    }
    const body = await request.arrayBuffer();
    if (body.byteLength > HUMAN_AVATAR_MAX_BYTES) {
      return Response.json({ code: "avatar_too_large", message: "Image is too large" }, { status: 413 });
    }
    return proxyXMatrixRequest(
      {
        route: HUB_ROUTES.me_avatar,
        method: "POST",
        authorization: request.headers.get("authorization") || undefined,
        headers: { "content-type": mimeType },
        body,
        signal: request.signal,
      },
      options,
    );
  }
  if (method === "DELETE") {
    return proxyXMatrixRequest(
      {
        route: HUB_ROUTES.me_avatar,
        method: "DELETE",
        authorization: request.headers.get("authorization") || undefined,
        signal: request.signal,
      },
      options,
    );
  }
  return Response.json({ error: "Method not allowed" }, { status: 405 });
}
