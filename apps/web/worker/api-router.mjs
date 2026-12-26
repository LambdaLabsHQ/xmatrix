import { createWebWorker } from "../worker-runtime.mjs";
import { handleAppSignInHandoffRoute } from "./api/app-sign-in-handoff.mjs";
import { handleAvatarProxyRoute, handleMeAvatarRoute } from "./api/avatar.mjs";
import { handleClientCompatibilityRoute } from "./api/client-compatibility.mjs";
import { handleClientDefectsRoute } from "./api/client-defects.mjs";
import {
  handleCliInstallRoute,
  handleGitHubAppSetupRoute,
  handleSecretRequestRoute,
  handleWebBuildRoute,
} from "./api/misc.mjs";
import { handleBrowserAuthRoute } from "./api/browser-auth.mjs";
import { handleNativeAuthRoute } from "./api/native-auth.mjs";
import { handleNativeSessionRoute } from "./api/native-session.mjs";
import { handlePublicEngagementRoute } from "./api/public-engagement.mjs";
import { tryHandleReleaseApiRoute } from "./api/releases.mjs";
import { tryHandlePrivateR2UploadRoute } from "./api/uploads.mjs";
import { dispatchXMatrixProxyRoute } from "./api/xmatrix-routes.mjs";

// Standalone routes have explicit ownership. The browser coverage checks
// consume these same keys alongside the shared protocol route registry.
const compatibility = (request, _url, env, _ctx, options) => handleClientCompatibilityRoute(request, env, options);
const fixedRoutes = new Map([
  ["/api/web-build", (request, _url, env) => handleWebBuildRoute(request, env)],
  ["/api/apps/github/setup", handleGitHubAppSetupRoute],
  ["/api/cli/install", handleCliInstallRoute],
  ["/api/client-compatibility", compatibility],
  ["/api/xmatrix/client-compatibility", compatibility],
  ["/api/client-defects", handleClientDefectsRoute],
  ["/api/xmatrix/app-sign-in-handoff", (request, url, env) => handleAppSignInHandoffRoute(request, url, env)],
  ["/api/xmatrix/native-session", (request, url, env, _ctx, options) => handleNativeSessionRoute(request, url, env, options)],
  ["/api/xmatrix/avatar", (request, url, _env, _ctx, options) => handleAvatarProxyRoute(request, url, options)],
  ["/api/xmatrix/me/avatar", (request, _url, env, _ctx, options) => handleMeAvatarRoute(request, { ...options, env })],
  ["/api/public/engagement", (request, url, env, _ctx, options) => handlePublicEngagementRoute(request, url, null, env, options)],
  ...["react", "vote", "comments"].map(action => [
    "/api/public/engagement/" + action,
    (request, url, env, _ctx, options) => handlePublicEngagementRoute(request, url, action, env, options),
  ]),
  ...["fulfill", "status"].map(action => [
    "/api/secret-requests/" + action,
    (request, _url, env, _ctx, options) => handleSecretRequestRoute(request, action, { ...options, env }),
  ]),
]);
/** @testonly */
export const standaloneApiPaths = Object.freeze([
  ...fixedRoutes.keys(),
  "/api/xmatrix/browser-auth/[...path]",
  "/api/xmatrix/native-auth/[...path]",
]);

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
 * without invoking the HTML handler.
 */
export async function handleWorkerApiRequest(request, url, env = {}, ctx = {}, options = {}) {
  const { pathname } = url;
  if (pathname !== "/api" && !pathname.startsWith("/api/")) {
    return null;
  }

  const handle = fixedRoutes.get(pathname);
  if (handle) return handle(request, url, env, ctx, options);

  // Release manifests and release asset download fallbacks
  const releaseResponse = await tryHandleReleaseApiRoute(request, url, env, options);
  if (releaseResponse) return releaseResponse;

  if (pathname.startsWith("/api/xmatrix/browser-auth/")) {
    const segments = decodeSegments(pathname.slice("/api/xmatrix/browser-auth/".length));
    return handleBrowserAuthRoute(request, url, segments, env, options);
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
