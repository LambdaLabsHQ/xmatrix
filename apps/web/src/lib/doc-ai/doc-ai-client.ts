/**
 * Browser transport client for Built-in Document AI (`/api/xmatrix/spaces/:spaceId/doc-ai/*`).
 * Uses the shared xMatrix browser transport (`xmatrixHubRead` + `xmatrixRawResponse`).
 */
import {
  HUB_ROUTES,
  WEB_PROXY_ROUTES,
  type DocAiStatusResponse,
  type DocAiTurnEvent,
  type DocAiTurnRequest,
} from "@xmatrix/protocol";
import { xmatrixRawResponse } from "@/lib/query/api-client";
import { xmatrixHubRead } from "@/lib/query/hub-read";
import { consumeDocAiTurnResponse, DocAiClientError } from "./doc-ai-sse";

export { DocAiClientError };

const STATUS_CACHE_TTL_MS = 5 * 60_000;
const statusCache = new Map<string, { readonly enabled: boolean; readonly fetchedAt: number }>();

export async function readDocAiStatus(
  spaceId: string,
  token: string,
  signal?: AbortSignal,
): Promise<DocAiStatusResponse> {
  return xmatrixHubRead<DocAiStatusResponse>({
    hubPath: HUB_ROUTES.space_doc_ai_status(spaceId),
    webUrl: WEB_PROXY_ROUTES.space_doc_ai_status(spaceId),
    token,
    signal,
  });
}

/** Cached Space-level Built-in AI availability probe (fail-closed `false` on error or draining). */
export async function checkSpaceDocAiEnabled(
  spaceId: string,
  token: string,
  signal?: AbortSignal,
): Promise<boolean> {
  const cached = statusCache.get(spaceId);
  if (cached && Date.now() - cached.fetchedAt < STATUS_CACHE_TTL_MS) {
    return cached.enabled;
  }
  try {
    const status = await readDocAiStatus(spaceId, token, signal);
    const enabled = Boolean(status.enabled && !status.draining);
    statusCache.set(spaceId, { enabled, fetchedAt: Date.now() });
    return enabled;
  } catch {
    return false;
  }
}

export async function streamDocAiTurn(input: {
  readonly spaceId: string;
  readonly token: string;
  readonly request: DocAiTurnRequest;
  readonly onEvent: (event: DocAiTurnEvent) => void;
  readonly signal?: AbortSignal;
}): Promise<void> {
  const token = input.token.trim();
  if (!token) {
    throw new DocAiClientError(
      "unauthorized",
      401,
      "Sign in to use Built-in Document AI.",
      false,
    );
  }

  const response = await xmatrixRawResponse(
    WEB_PROXY_ROUTES.space_doc_ai_turns(input.spaceId),
    {
      method: "POST",
      headers: {
        "content-type": "application/json",
        accept: "text/event-stream",
        authorization: `Bearer ${token}`,
      },
      body: JSON.stringify(input.request),
      credentials: "include",
      signal: input.signal,
    },
    HUB_ROUTES.space_doc_ai_turns(input.spaceId),
  );
  await consumeDocAiTurnResponse(response, input.onEvent);
}
