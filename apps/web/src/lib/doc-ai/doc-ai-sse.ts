/**
 * Pure SSE frame parser and error model for Built-in Document AI browser turns.
 */
import type { DocAiCreditErrorCode, DocAiTurnEvent } from "@xmatrix/protocol";

const CREDIT_ERROR_CODES: ReadonlySet<string> = new Set<DocAiCreditErrorCode>([
  "ai_trial_exhausted",
  "ai_business_required",
  "ai_credits_exhausted",
]);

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
    return CREDIT_ERROR_CODES.has(this.code) || this.status === 402;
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

export async function consumeDocAiTurnResponse(
  response: Response,
  onEvent: (event: DocAiTurnEvent) => void,
): Promise<void> {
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
  let sawTerminalEvent = false;
  const emit = (event: DocAiTurnEvent) => {
    if (event.type === "done" || event.type === "error") {
      sawTerminalEvent = true;
    }
    onEvent(event);
  };
  try {
    while (true) {
      const { value, done } = await reader.read();
      if (done) break;
      buffer += decoder.decode(value, { stream: true }).replace(/\r\n/gu, "\n");
      buffer = parseDocAiTurnSseChunk(buffer, emit);
    }
    if (buffer.trim()) {
      parseDocAiTurnSseChunk(`${buffer}\n\n`, emit);
    }
  } finally {
    reader.releaseLock();
  }
  if (!sawTerminalEvent) {
    throw new DocAiClientError(
      "stream_incomplete",
      502,
      "Document AI stream ended unexpectedly before completion",
      true,
    );
  }
}
