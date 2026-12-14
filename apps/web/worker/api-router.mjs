import { createWebWorker } from "../worker-runtime.mjs";
import { handleAvatarProxyRoute, handleMeAvatarRoute } from "./api/avatar.mjs";
import { handleClientCompatibilityRoute } from "./api/client-compatibility.mjs";
import { handleClientDefectsRoute } from "./api/client-defects.mjs";
import {
  handleCliInstallRoute,
  handleGitHubAppSetupRoute,
  handleSecretRequestRoute,
  handleWebBuildRoute,
} from "./api/misc.mjs";
import { handleNativeAuthRoute } from "./api/native-auth.mjs";
import { handleNativeSessionRoute } from "./api/native-session.mjs";
import { tryHandleReleaseApiRoute } from "./api/releases.mjs";
import { tryHandlePrivateR2UploadRoute } from "./api/uploads.mjs";
import { dispatchXMatrixProxyRoute } from "./api/xmatrix-routes.mjs";

function decodeSegments(rawPath) {
  return rawPath
    .split("/")
    .filter(Boolean)
    .map((segment) => {
      try {
        return decodeURIComponent(segment);
      } catch {
        return segment;
      }
    });
}

/**
 * Unified native Cloudflare Worker router for all `/api/*` endpoints.
 *
 * Returns `null` for non-`/api/*` requests so static assets and HTML/SSR
 * fallbacks proceed untouched. Every `/api/*` path is answered natively
 * without entering Next.js or OpenNext.
 */
export async function handleWorkerApiRequest(request, url, env = {}, ctx = {}, options = {}) {
  const { pathname } = url;
  if (pathname !== "/api" && !pathname.startsWith("/api/")) {
    return null;
  }

  // Dedicated non-/api/xmatrix routes
  if (pathname === "/api/web-build") {
    return handleWebBuildRoute(request, env);
  }
  if (pathname === "/api/apps/github/setup") {
    return handleGitHubAppSetupRoute(request, url, env);
  }
  if (pathname === "/api/cli/install") {
    return handleCliInstallRoute(request, url);
  }
  if (pathname === "/api/client-compatibility" || pathname === "/api/xmatrix/client-compatibility") {
    return handleClientCompatibilityRoute(request, env, options);
  }
  if (pathname === "/api/client-defects") {
    return handleClientDefectsRoute(request, url, env, ctx, options);
  }
  if (pathname === "/api/secret-requests/fulfill") {
    return handleSecretRequestRoute(request, "fulfill", { ...options, env });
  }
  if (pathname === "/api/secret-requests/status") {
    return handleSecretRequestRoute(request, "status", { ...options, env });
  }

  // Release manifests and release asset download fallbacks
  const releaseResponse = await tryHandleReleaseApiRoute(request, url, env, options);
  if (releaseResponse) return releaseResponse;

  // Dedicated /api/xmatrix/* endpoints
  if (pathname === "/api/xmatrix/native-session") {
    return handleNativeSessionRoute(request, url, env, options);
  }
  if (pathname === "/api/xmatrix/avatar") {
    return handleAvatarProxyRoute(request, url, options);
  }
  if (pathname === "/api/xmatrix/me/avatar") {
    return handleMeAvatarRoute(request, { ...options, env });
  }
  if (pathname.startsWith("/api/xmatrix/native-auth/")) {
    const segments = decodeSegments(pathname.slice("/api/xmatrix/native-auth/".length));
    return handleNativeAuthRoute(request, url, segments, env, options);
  }
  if (pathname.startsWith("/api/xmatrix/relay-v2/private-r2/uploads/")) {
    const uploadSegments = decodeSegments(pathname.slice("/api/xmatrix/relay-v2/private-r2/uploads/".length));
    const uploadResponse = await tryHandlePrivateR2UploadRoute(request, uploadSegments, env, options);
    if (uploadResponse) return uploadResponse;
  }
  if (pathname.startsWith("/api/xmatrix/")) {
    const segments = decodeSegments(pathname.slice("/api/xmatrix/".length));
    return dispatchXMatrixProxyRoute(request, url, segments, { ...options, env });
  }

  return Response.json({ error: "Not found" }, { status: 404 });
}

/**
 * Creates a full native Cloudflare Worker with all 28 `/api/*` handlers mounted
 * ahead of `fallbackHandler` (used by the prebundled native Worker build).
 */
export function createNativeWebWorker({ fallbackHandler, applyHeaders = true } = {}) {
  return createWebWorker({
    fallbackHandler,
    apiHandler: handleWorkerApiRequest,
    applyHeaders,
  });
}
