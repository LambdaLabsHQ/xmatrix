/**
 * Browser client for Built-in Document AI (`/api/xmatrix/spaces/:spaceId/doc-ai/*`).
 * Works with zero local CLI or machine connected.
 */
import {
  WEB_PROXY_ROUTES,
  isDocAiCreditErrorCode,
  type DocAiCreditErrorCode,
  type DocAiStatusResponse,
  type DocAiTurnEvent,
  type DocAiTurnRequest,
} from "@xmatrix/protocol";

export class DocAiClientError extends Error {
  readonly code: DocAiCreditErrorCode | string;
  readonly status: number;
  readonly retryable: boolean;

  constructor(
    code: DocAiCreditErrorCode | string,
    status: number,
    message: string,
    retryable = false,
  ) {
    super(message);
    this.name = "DocAiClientError";
    this.code = code;
    this.status = status;
    this.retryable = retryable;
  }

  get requiresBusinessUpgrade(): boolean {
    return isDocAiCreditErrorCode(this.code) || this.status === 402;
  }
}

export function parseDocAiTurnSseChunk(
  buffer: string,
  emit: (event: DocAiTurnEvent) => void,
): string {
  let rest = buffer;
  let splitIdx = rest.indexOf("\n\n");
  while (splitIdx !== -1) {
    const rawFrame = rest.slice(0, splitIdx);
    rest = rest.slice(splitIdx + 2);
    const dataLines: string[] = [];
    for (const rawLine of rawFrame.split("\n")) {
      const line = rawLine.replace(/\r$/u, "");
      if (line.startsWith("data:")) dataLines.push(line.slice(5).trimStart());
    }
    const payloadText = dataLines.join("\n").trim();
    if (payloadText) {
      try {
        const parsed = JSON.parse(payloadText) as DocAiTurnEvent;
        if (parsed && typeof parsed === "object" && typeof parsed.type === "string") {
          emit(parsed);
        }
      } catch {
        // Ignore malformed partial frames.
      }
    }
    splitIdx = rest.indexOf("\n\n");
  }
  return rest;
}

export async function readDocAiStatus(
  spaceId: string,
  token: string,
  signal?: AbortSignal,
  fetchImpl: typeof fetch = fetch,
): Promise<DocAiStatusResponse> {
  const headers = new Headers({ accept: "application/json" });
  if (token.trim()) headers.set("authorization", `Bearer ${token.trim()}`);
  const response = await fetchImpl(WEB_PROXY_ROUTES.space_doc_ai_status(spaceId), {
    method: "GET",
    headers,
    credentials: "include",
    cache: "no-store",
    signal,
  });
  if (!response.ok) {
    throw new DocAiClientError(`http_${response.status}`, response.status, "Document AI status unavailable");
  }
  return (await response.json()) as DocAiStatusResponse;
}

export async function streamDocAiTurn(input: {
  readonly spaceId: string;
  readonly token: string;
  readonly request: DocAiTurnRequest;
  readonly onEvent: (event: DocAiTurnEvent) => void;
  readonly signal?: AbortSignal;
  readonly fetchImpl?: typeof fetch;
}): Promise<void> {
  const fetcher = input.fetchImpl ?? fetch;
  const headers = new Headers({
    "content-type": "application/json",
    accept: "text/event-stream",
  });
  if (input.token.trim()) {
    headers.set("authorization", `Bearer ${input.token.trim()}`);
  }

  const response = await fetcher(WEB_PROXY_ROUTES.space_doc_ai_turns(input.spaceId), {
    method: "POST",
    headers,
    body: JSON.stringify(input.request),
    credentials: "include",
    cache: "no-store",
    signal: input.signal,
  });

  if (!response.ok) {
    const payload = await response.json().catch(() => null) as {
      error?: string;
      code?: string;
      retryable?: boolean;
    } | null;
    throw new DocAiClientError(
      typeof payload?.code === "string" ? payload.code : `http_${response.status}`,
      response.status,
      typeof payload?.error === "string" && payload.error.trim()
        ? payload.error.trim()
        : "Built-in Document AI request failed",
      payload?.retryable === true,
    );
  }

  if (!response.body) {
    throw new DocAiClientError("empty_stream", 502, "Document AI returned an empty stream", true);
  }

  const reader = response.body.getReader();
  const decoder = new TextDecoder();
  let buffer = "";
  try {
    while (true) {
      const { value, done } = await reader.read();
      if (done) break;
      buffer += decoder.decode(value, { stream: true }).replace(/\r\n/gu, "\n");
      buffer = parseDocAiTurnSseChunk(buffer, input.onEvent);
    }
    if (buffer.trim()) {
      parseDocAiTurnSseChunk(`${buffer}\n\n`, input.onEvent);
    }
  } finally {
    reader.releaseLock();
  }
}
