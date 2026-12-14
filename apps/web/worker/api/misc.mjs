import { HUB_ROUTES, withRoute } from "@xmatrix/protocol";
import { getRuntimeEnvVar } from "../request-context.mjs";
import { forwardXMatrixRequest } from "./hub-proxy.mjs";
import { resolveWorkerHubOrigin } from "./native-session-core.mjs";

export function handleGitHubAppSetupRoute(request, url, env) {
  if (request.method.toUpperCase() !== "GET") {
    return Response.json({ error: "Method not allowed" }, { status: 405 });
  }
  const callbackUrl = new URL(withRoute(resolveWorkerHubOrigin(env), "/api/apps/github/setup"));
  callbackUrl.search = url.search;
  return Response.redirect(callbackUrl.href, 302);
}

export function handleCliInstallRoute(request, url) {
  if (request.method.toUpperCase() !== "GET") {
    return Response.json({ error: "Method not allowed" }, { status: 405 });
  }
  return new Response(null, {
    status: 302,
    headers: {
      location: new URL("/docs", url.href).href,
      "cache-control": "no-store",
    },
  });
}

export function handleWebBuildRoute(request, env) {
  const method = request.method.toUpperCase();
  if (method !== "GET" && method !== "HEAD") {
    return Response.json({ error: "Method not allowed" }, { status: 405 });
  }
  const buildId = (typeof env?.XMATRIX_WEB_BUILD_ID === "string" ? env.XMATRIX_WEB_BUILD_ID.trim() : "")
    || getRuntimeEnvVar("XMATRIX_WEB_BUILD_ID")?.trim()
    || getRuntimeEnvVar("NEXT_PUBLIC_XMATRIX_WEB_BUILD_ID")?.trim()
    || "";
  const version = (typeof env?.XMATRIX_RELEASE_VERSION === "string" ? env.XMATRIX_RELEASE_VERSION.trim() : "")
    || getRuntimeEnvVar("XMATRIX_RELEASE_VERSION")?.trim()
    || "";
  const body = method === "HEAD"
    ? null
    : JSON.stringify({ buildId, ...(version ? { version } : {}) });
  return new Response(body, {
    status: 200,
    headers: {
      "content-type": "application/json",
      "cache-control": "no-store, no-cache, must-revalidate, max-age=0",
      pragma: "no-cache",
    },
  });
}

export function handleSecretRequestRoute(request, kind, options = {}) {
  if (request.method.toUpperCase() !== "POST") {
    return Response.json({ error: "Method not allowed" }, { status: 405 });
  }
  const route = kind === "fulfill"
    ? HUB_ROUTES.secret_request_fulfill
    : HUB_ROUTES.secret_request_status;
  return forwardXMatrixRequest(request, { method: "POST", route }, options);
}
