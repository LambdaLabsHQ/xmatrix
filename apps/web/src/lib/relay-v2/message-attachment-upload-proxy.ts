import {
  RELAY_V2_BLOB_UPLOAD_CHECKSUM_HEADER,
  RELAY_V2_BLOB_UPLOAD_PART_STATE_HEADER,
  RELAY_V2_BLOB_UPLOAD_PREFIX,
  relayV2BlobUploadPaths,
} from "@xmatrix/protocol/relay-v2/message-attachment";
import { withRoute } from "@xmatrix/protocol";
import { getXMatrixHubUrl } from "@/lib/xmatrix";
import { getProxyAuthorization } from "@/extension-app/hub-proxy";
import {
  ProxySessionRefreshError,
  classifyProxyFailure,
  logProxyFailure,
} from "@/lib/xmatrix-proxy-failure";

const FORWARDED_UPLOAD_HEADERS = [
  "content-type",
  "content-length",
  RELAY_V2_BLOB_UPLOAD_CHECKSUM_HEADER,
  RELAY_V2_BLOB_UPLOAD_PART_STATE_HEADER,
] as const;

/** Stream one browser upload (whole body or multipart part) to its scoped Hub authority route. */
export async function proxyMessageAttachmentUpload(input: {
  request: Request;
  intentId: string;
  visibilityScopeId?: string;
  partNumber?: number;
}) {
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 15 * 60_000);
  const uploadPath = input.partNumber !== undefined && input.visibilityScopeId !== undefined
    ? relayV2BlobUploadPaths(input.intentId, input.visibilityScopeId).part(input.partNumber)
    : `${RELAY_V2_BLOB_UPLOAD_PREFIX}/${encodeURIComponent(input.intentId)}${
      input.visibilityScopeId === undefined ? "" : `/scope/${encodeURIComponent(input.visibilityScopeId)}`
    }`;

  const startedAt = Date.now();
  try {
    const authorization = await getProxyAuthorization(input.request.headers.get("authorization") || undefined)
      .catch((cause) => { throw new ProxySessionRefreshError(cause); });
    const headers: Record<string, string> = authorization ? { authorization } : {};
    for (const name of FORWARDED_UPLOAD_HEADERS) {
      const value = input.request.headers.get(name);
      if (value) headers[name] = value;
    }

    const response = await fetch(withRoute(getXMatrixHubUrl(), uploadPath), {
      method: "PUT",
      headers,
      body: input.request.body,
      credentials: "omit",
      cache: "no-store",
      signal: controller.signal,
      ...(input.request.body ? { duplex: "half" } : {}),
    });

    return new Response(await response.arrayBuffer(), {
      status: response.status,
      headers: {
        "content-type": response.headers.get("content-type") || "application/json",
        "cache-control": response.headers.get("cache-control") || "no-store",
      },
    });
  } catch (cause) {
    const failure = classifyProxyFailure({ cause, timedOut: controller.signal.aborted });
    logProxyFailure({
      route: input.request.url,
      method: input.request.method,
      elapsedMs: Date.now() - startedAt,
      failure,
      cause,
    });
    return Response.json(
      { error: failure.error, reason: failure.reason, retryable: failure.retryable },
      { status: failure.status },
    );
  } finally {
    clearTimeout(timeout);
  }
}
