import { withRoute } from "@xmatrix/protocol";
import {
  RELAY_V2_BLOB_UPLOAD_CHECKSUM_HEADER,
  RELAY_V2_BLOB_UPLOAD_PART_STATE_HEADER,
  RELAY_V2_BLOB_UPLOAD_PREFIX,
  relayV2BlobUploadPaths,
} from "@xmatrix/protocol/relay-v2/message-attachment";
import { fetchEdgeHub } from "../../edge-hub-proxy.mjs";
import {
  ProxySessionRefreshError,
  getProxyAuthorization,
  proxyFailureResponse,
} from "./hub-proxy.mjs";
import { resolveWorkerHubOrigin } from "./native-session-core.mjs";

async function proxyMessageAttachmentUpload({ request, intentId, visibilityScopeId, partNumber, env, fetchImpl }) {
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 15 * 60_000);
  const uploadPath = partNumber !== undefined && visibilityScopeId !== undefined
    ? relayV2BlobUploadPaths(intentId, visibilityScopeId).part(partNumber)
    : `${RELAY_V2_BLOB_UPLOAD_PREFIX}/${encodeURIComponent(intentId)}` +
      (visibilityScopeId === undefined ? "" : `/scope/${encodeURIComponent(visibilityScopeId)}`);

  const startedAt = Date.now();
  try {
    const authorization = await getProxyAuthorization(
      request.headers.get("authorization") || undefined,
      undefined,
      { env, fetch: fetchImpl },
    ).catch((cause) => {
      throw new ProxySessionRefreshError(cause);
    });

    const { response } = await fetchEdgeHub(
      env,
      withRoute(resolveWorkerHubOrigin(env), uploadPath),
      {
        method: "PUT",
        headers: {
          ...(authorization ? { authorization } : {}),
          ...(request.headers.get("content-type")
            ? { "content-type": request.headers.get("content-type") || "" }
            : {}),
          ...(request.headers.get("content-length")
            ? { "content-length": request.headers.get("content-length") || "" }
            : {}),
          ...(request.headers.get(RELAY_V2_BLOB_UPLOAD_CHECKSUM_HEADER)
            ? {
                [RELAY_V2_BLOB_UPLOAD_CHECKSUM_HEADER]:
                  request.headers.get(RELAY_V2_BLOB_UPLOAD_CHECKSUM_HEADER) || "",
              }
            : {}),
          ...(request.headers.get(RELAY_V2_BLOB_UPLOAD_PART_STATE_HEADER)
            ? {
                [RELAY_V2_BLOB_UPLOAD_PART_STATE_HEADER]:
                  request.headers.get(RELAY_V2_BLOB_UPLOAD_PART_STATE_HEADER) || "",
              }
            : {}),
        },
        body: request.body,
        cache: "no-store",
        signal: controller.signal,
        ...(request.body ? { duplex: "half" } : {}),
      },
      fetchImpl ? { fetch: fetchImpl } : {},
    );

    return new Response(await response.arrayBuffer(), {
      status: response.status,
      headers: {
        "content-type": response.headers.get("content-type") || "application/json",
        "cache-control": response.headers.get("cache-control") || "no-store",
      },
    });
  } catch (cause) {
    return proxyFailureResponse({
      route: request.url,
      method: request.method,
      startedAt,
      cause,
      timedOut: controller.signal.aborted,
    });
  } finally {
    clearTimeout(timeout);
  }
}

function parsePrivateR2UploadTarget(segments) {
  if (segments.length === 1) {
    return { intentId: segments[0] };
  }
  if (segments.length === 3 && segments[1] === "scope") {
    return { intentId: segments[0], visibilityScopeId: segments[2] };
  }
  if (
    segments.length === 6 &&
    segments[1] === "multipart" &&
    segments[2] === "parts" &&
    segments[4] === "scope"
  ) {
    return {
      intentId: segments[0],
      visibilityScopeId: segments[5],
      rawPartNumber: segments[3],
    };
  }
  return null;
}

/**
 * Matches and handles PUT requests under `/api/xmatrix/relay-v2/private-r2/uploads/...`.
 * Returns `null` if the path belongs to multipart JSON control endpoints (which go to `xmatrix-routes.mjs`).
 */
export async function tryHandlePrivateR2UploadRoute(request, segments, env, options = {}) {
  const target = parsePrivateR2UploadTarget(segments);
  if (!target) return null;
  if (request.method.toUpperCase() !== "PUT") {
    return Response.json({ error: "Method not allowed" }, { status: 405 });
  }
  let partNumber;
  if (target.rawPartNumber !== undefined) {
    if (!/^[1-9][0-9]{0,4}$/u.test(target.rawPartNumber)) {
      return Response.json({ error: "part number is invalid", code: "invalid_request" }, { status: 400 });
    }
    partNumber = Number(target.rawPartNumber);
  }
  return proxyMessageAttachmentUpload({
    request,
    intentId: target.intentId,
    visibilityScopeId: target.visibilityScopeId,
    partNumber,
    env,
    fetchImpl: options.fetch,
  });
}
