import {
  HUB_SERVICE_BINDING_NAME,
  HUB_TRANSPORT_HEADER,
  appendServerTiming,
  fetchEdgeHub,
  formatHubServerTiming,
} from "../../edge-hub-proxy.mjs";
import { getWorkerEnv } from "./worker-request-context";

export { HUB_TRANSPORT_HEADER, appendServerTiming, formatHubServerTiming };

export type ServerHubTransport = "service-binding" | "https-fallback" | "https";

export interface ServerHubFetchResult {
  response: Response;
  transport: ServerHubTransport;
  placement: string;
  hubDurationMs: number;
}

type HubServiceBinding = {
  fetch(input: RequestInfo | URL, init?: RequestInit): Promise<Response>;
};

function getHubServiceBinding(): HubServiceBinding | undefined {
  const workerBinding = getWorkerEnv()?.[HUB_SERVICE_BINDING_NAME] as HubServiceBinding | undefined;
  if (workerBinding && typeof workerBinding.fetch === "function") return workerBinding;
  return undefined;
}

/**
 * Fetches a Hub URL from a server-rendered document, preferring the
 * Cloudflare Worker Service Binding (`XMATRIX_HUB`) when bound so server-side
 * Web → Hub traffic bypasses public DNS/TLS and same-zone SaaS recursion.
 */
export async function fetchXMatrixHub(
  url: string | URL,
  init?: RequestInit & { duplex?: "half" },
  options?: { idempotentFallback?: boolean; fetch?: typeof fetch; binding?: HubServiceBinding },
): Promise<ServerHubFetchResult> {
  const targetUrl = typeof url === "string" ? url : url.toString();
  const binding = options?.binding ?? getHubServiceBinding();
  const hop = await fetchEdgeHub(
    binding ? { [HUB_SERVICE_BINDING_NAME]: binding } : undefined,
    targetUrl,
    init,
    {
      ...(options?.fetch ? { fetch: options.fetch } : {}),
      ...(options?.idempotentFallback !== undefined
        ? { idempotentFallback: options.idempotentFallback }
        : {}),
    },
  );
  return hop as ServerHubFetchResult;
}
