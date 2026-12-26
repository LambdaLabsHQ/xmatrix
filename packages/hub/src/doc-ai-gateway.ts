/**
 * Stateless `ai-gateway` client slot (`XMatrix-AI-Protocol: 2`).
 *
 * Reads gateway endpoint & signing credentials strictly from Worker Secrets
 * (`XMATRIX_AI_GATEWAY_URL`, plus Ed25519 / HMAC-SHA256 / Bearer credential).
 * When unconfigured, falls back cleanly to a noop disabled gateway so public
 * deployments and CI stay completely self-contained.
 */
import { ControlError } from "@xmatrix/db";
import {
  DOC_AI_GATEWAY_CAPABILITIES_PATH,
  DOC_AI_GATEWAY_STREAM_PATH,
  XMATRIX_AI_HMAC_SIGNATURE_HEADER,
  XMATRIX_AI_HMAC_TIMESTAMP_HEADER,
  XMATRIX_AI_PROTOCOL_HEADER,
  XMATRIX_AI_PROTOCOL_VERSION,
  XMATRIX_AI_SIGNATURE_HEADER,
  docAiGatewaySigningPayload,
  parseDocAiGatewayCapabilities,
  parseDocAiGatewayEvent,
  sha256Hex,
  type DocAiGatewayCapabilities,
  type DocAiGatewayEvent,
  type DocAiGatewayStreamRequest,
} from "@xmatrix/protocol";
import { base64DecodeBytes, base64UrlEncodeBytes } from "./relay-v2-primitives";
import type { Env } from "./types";

export type DocAiGatewayEnv = Pick<
  Env,
  | "XMATRIX_AI_GATEWAY_URL"
  | "XMATRIX_AI_GATEWAY_SECRET"
  | "XMATRIX_AI_GATEWAY_SIGNING_PRIVATE_KEY"
  | "XMATRIX_AI_GATEWAY_KEY_ID"
  | "XMATRIX_AI_SERVICE_TOKEN"
>;

export interface DocAiGateway {
  readonly enabled: boolean;
  capabilities(signal?: AbortSignal): Promise<DocAiGatewayCapabilities | null>;
  streamTurn(request: DocAiGatewayStreamRequest, signal?: AbortSignal): AsyncIterable<DocAiGatewayEvent>;
}

export class DocAiGatewayError extends ControlError {
  readonly refundable: boolean;

  constructor(
    code: string,
    message: string,
    retryable: boolean,
    refundable: boolean,
    status = 502,
  ) {
    super(code, status, message, retryable);
    this.name = "DocAiGatewayError";
    this.refundable = refundable;
  }
}

const DEFAULT_DISABLED_CAPABILITIES: DocAiGatewayCapabilities = {
  tiers: ["auto"],
  selectModels: [],
  draining: false,
};

const MAX_SSE_EVENT_BYTES = 256 * 1024;
const CAPABILITIES_TIMEOUT_MS = 5_000;

function normalizeGatewayOrigin(raw: string | undefined): string | null {
  const trimmed = raw?.trim();
  if (!trimmed) return null;
  try {
    const parsed = new URL(trimmed);
    if (parsed.protocol !== "https:" && parsed.protocol !== "http:") return null;
    let pathname = parsed.pathname;
    while (pathname.endsWith("/")) pathname = pathname.slice(0, -1);
    return parsed.origin + pathname;
  } catch {
    return null;
  }
}

function bytesToHex(bytes: Uint8Array): string {
  let out = "";
  for (let i = 0; i < bytes.length; i += 1) {
    out += bytes[i]!.toString(16).padStart(2, "0");
  }
  return out;
}

function stripPem(raw: string): string {
  return raw
    .replace(/-----BEGIN [A-Z0-9 ]+-----/gu, "")
    .replace(/-----END [A-Z0-9 ]+-----/gu, "")
    .replace(/\s+/gu, "");
}

function toArrayBuffer(bytes: Uint8Array): ArrayBuffer {
  const copy = new Uint8Array(bytes.byteLength);
  copy.set(bytes);
  return copy.buffer;
}

async function signHmacSha256Hex(secret: string, payload: string): Promise<string> {
  const enc = new TextEncoder();
  const key = await crypto.subtle.importKey(
    "raw",
    enc.encode(secret),
    { name: "HMAC", hash: "SHA-256" },
    false,
    ["sign"],
  );
  const sig = await crypto.subtle.sign("HMAC", key, enc.encode(payload));
  return bytesToHex(new Uint8Array(sig));
}

async function signEd25519Base64Url(privateKeyRaw: string, payload: string): Promise<string> {
  const pkcs8 = toArrayBuffer(base64DecodeBytes(stripPem(privateKeyRaw)));
  const key = await crypto.subtle.importKey("pkcs8", pkcs8, { name: "Ed25519" }, false, ["sign"]);
  const sig = await crypto.subtle.sign("Ed25519", key, new TextEncoder().encode(payload));
  return base64UrlEncodeBytes(new Uint8Array(sig));
}

export async function buildDocAiGatewayAuthHeaders(input: {
  readonly env: DocAiGatewayEnv;
  readonly method: string;
  readonly path: string;
  readonly body: string;
  readonly nowSec?: number;
}): Promise<Headers> {
  const headers = new Headers();
  headers.set(XMATRIX_AI_PROTOCOL_HEADER, XMATRIX_AI_PROTOCOL_VERSION);
  const ts = String(Math.floor(input.nowSec ?? Date.now() / 1_000));
  const bodyDigest = await sha256Hex(input.body);

  const edKey = input.env.XMATRIX_AI_GATEWAY_SIGNING_PRIVATE_KEY?.trim();
  const edKid = input.env.XMATRIX_AI_GATEWAY_KEY_ID?.trim();
  if (edKey && edKid) {
    const signingText = docAiGatewaySigningPayload({
      method: input.method,
      path: input.path,
      timestampSec: ts,
      bodySha256Hex: bodyDigest,
      scheme: "ed25519",
    });
    const sig = await signEd25519Base64Url(edKey, signingText);
    headers.set(XMATRIX_AI_SIGNATURE_HEADER, `v1; kid=${edKid}; t=${ts}; sig=${sig}`);
  }

  const hmacSecret = input.env.XMATRIX_AI_GATEWAY_SECRET?.trim();
  if (hmacSecret) {
    const signingText = docAiGatewaySigningPayload({
      method: input.method,
      path: input.path,
      timestampSec: ts,
      bodySha256Hex: bodyDigest,
      scheme: "hmac",
    });
    const sigHex = await signHmacSha256Hex(hmacSecret, signingText);
    headers.set(XMATRIX_AI_HMAC_TIMESTAMP_HEADER, ts);
    headers.set(XMATRIX_AI_HMAC_SIGNATURE_HEADER, sigHex);
  }

  const bearer = input.env.XMATRIX_AI_SERVICE_TOKEN?.trim();
  if (bearer) {
    headers.set("authorization", `Bearer ${bearer}`);
  }
  return headers;
}

function hasGatewayAuthCredential(env: DocAiGatewayEnv): boolean {
  const hasEd = Boolean(
    env.XMATRIX_AI_GATEWAY_SIGNING_PRIVATE_KEY?.trim() && env.XMATRIX_AI_GATEWAY_KEY_ID?.trim(),
  );
  return hasEd || Boolean(env.XMATRIX_AI_GATEWAY_SECRET?.trim()) || Boolean(env.XMATRIX_AI_SERVICE_TOKEN?.trim());
}

/** Parse an SSE byte stream into allowlisted `DocAiGatewayEvent` items. */
export async function* parseDocAiSseStream(
  body: ReadableStream<Uint8Array>,
  signal?: AbortSignal,
): AsyncGenerator<DocAiGatewayEvent> {
  const reader = body.getReader();
  const decoder = new TextDecoder();
  let buffer = "";
  let currentEvent = "";
  let dataLines: string[] = [];
  let bufferedDataBytes = 0;

  const flushFrame = (): DocAiGatewayEvent | null => {
    const eventName = currentEvent;
    const rawData = dataLines.join("\n").trim();
    currentEvent = "";
    dataLines = [];
    bufferedDataBytes = 0;
    if (!rawData || rawData === "[DONE]") return null;
    let parsed: unknown;
    try {
      parsed = JSON.parse(rawData);
    } catch {
      return null;
    }
    return parseDocAiGatewayEvent(eventName, parsed);
  };

  try {
    while (true) {
      if (signal?.aborted) {
        throw new DocAiGatewayError("doc_ai_aborted", "Document AI request was cancelled", false, false, 499);
      }
      const { value, done } = await reader.read();
      if (done) break;
      buffer += decoder.decode(value, { stream: true });
      let newlineIdx = buffer.indexOf("\n");
      while (newlineIdx !== -1) {
        const line = buffer.slice(0, newlineIdx).replace(/\r$/u, "");
        buffer = buffer.slice(newlineIdx + 1);
        if (line === "") {
          const evt = flushFrame();
          if (evt) yield evt;
        } else if (line.startsWith(":")) {
          // SSE comment / heartbeat
        } else if (line.startsWith("event:")) {
          currentEvent = line.slice(6).trim();
        } else if (line.startsWith("data:")) {
          const chunk = line.slice(5).trimStart();
          bufferedDataBytes += chunk.length;
          if (bufferedDataBytes > MAX_SSE_EVENT_BYTES) {
            throw new DocAiGatewayError(
              "gateway_event_too_large",
              "AI gateway event exceeded size limit",
              false,
              false,
              502,
            );
          }
          dataLines.push(chunk);
        }
        newlineIdx = buffer.indexOf("\n");
      }
    }
    const tail = buffer.replace(/\r$/u, "");
    if (tail.startsWith("data:")) dataLines.push(tail.slice(5).trimStart());
    const finalEvt = flushFrame();
    if (finalEvt) yield finalEvt;
  } finally {
    await reader.cancel().catch(() => undefined);
    reader.releaseLock();
  }
}

export function createNoopDocAiGateway(): DocAiGateway {
  return {
    enabled: false,
    async capabilities() {
      return DEFAULT_DISABLED_CAPABILITIES;
    },
    streamTurn() {
      const err = new DocAiGatewayError(
        "doc_ai_not_configured",
        "Built-in Document AI is not configured on this deployment",
        false,
        true,
        503,
      );
      return {
        [Symbol.asyncIterator](): AsyncIterator<DocAiGatewayEvent> {
          return { next: () => Promise.reject(err) };
        },
      };
    },
  };
}

export function createDocAiGateway(
  env: DocAiGatewayEnv,
  fetchImpl: typeof fetch = fetch,
): DocAiGateway {
  const baseUrl = normalizeGatewayOrigin(env.XMATRIX_AI_GATEWAY_URL);
  if (!baseUrl || !hasGatewayAuthCredential(env)) {
    return createNoopDocAiGateway();
  }

  return {
    enabled: true,

    async capabilities(signal?: AbortSignal): Promise<DocAiGatewayCapabilities | null> {
      try {
        const headers = await buildDocAiGatewayAuthHeaders({
          env,
          method: "GET",
          path: DOC_AI_GATEWAY_CAPABILITIES_PATH,
          body: "",
        });
        headers.set("accept", "application/json");
        const timeout = AbortSignal.timeout(CAPABILITIES_TIMEOUT_MS);
        const combined = signal ? AbortSignal.any([signal, timeout]) : timeout;
        const res = await fetchImpl(`${baseUrl}${DOC_AI_GATEWAY_CAPABILITIES_PATH}`, {
          method: "GET",
          headers,
          signal: combined,
        });
        if (!res.ok) return null;
        return parseDocAiGatewayCapabilities(await res.json());
      } catch {
        return null;
      }
    },

    async *streamTurn(
      request: DocAiGatewayStreamRequest,
      signal?: AbortSignal,
    ): AsyncGenerator<DocAiGatewayEvent> {
      const serialized = JSON.stringify(request);
      const headers = await buildDocAiGatewayAuthHeaders({
        env,
        method: "POST",
        path: DOC_AI_GATEWAY_STREAM_PATH,
        body: serialized,
      });
      headers.set("content-type", "application/json");
      headers.set("accept", "text/event-stream, application/json");

      let response: Response;
      try {
        response = await fetchImpl(`${baseUrl}${DOC_AI_GATEWAY_STREAM_PATH}`, {
          method: "POST",
          headers,
          body: serialized,
          signal,
        });
      } catch (error) {
        const aborted = signal?.aborted || (error instanceof Error && error.name === "AbortError");
        throw new DocAiGatewayError(
          aborted ? "doc_ai_aborted" : "gateway_network_error",
          aborted ? "Document AI request was cancelled" : "AI gateway could not be reached",
          !aborted,
          false,
          aborted ? 499 : 502,
        );
      }

      if (!response.ok) {
        const body = await response.json().catch(() => null) as Record<string, unknown> | null;
        const version = response.headers.get(XMATRIX_AI_PROTOCOL_HEADER)
          ?? response.headers.get("x-xmatrix-ai-protocol");
        const v2 = version === XMATRIX_AI_PROTOCOL_VERSION;
        const detail = v2 && body?.error && typeof body.error === "object" && !Array.isArray(body.error)
          ? body.error as Record<string, unknown>
          : body;
        const code = typeof detail?.code === "string" && detail.code.trim()
          ? detail.code.trim().slice(0, 80)
          : `gateway_http_${response.status}`;
        const message = typeof detail?.message === "string" && detail.message.trim()
          ? detail.message.trim().slice(0, 400)
          : "AI gateway rejected the request";
        // Generic 5xx responses remain ambiguous. Only an explicit v2 zero-cost
        // rejection can release the reservation on a server error.
        const refundable = (response.status >= 400 && response.status < 500)
          || (v2 && detail?.outcomeHint === "failed_refundable" && detail.creditsCharged === 0);
        const retryable = typeof detail?.retryable === "boolean"
          ? detail.retryable : response.status === 429 || response.status >= 500;
        throw new DocAiGatewayError(code, message, retryable, refundable, response.status);
      }

      const contentType = response.headers.get("content-type")?.toLowerCase() ?? "";
      if (contentType.includes("application/json")) {
        const payload = await response.json().catch(() => null);
        if (payload && typeof payload === "object" && Array.isArray((payload as { events?: unknown }).events)) {
          for (const rawEvt of (payload as { events: unknown[] }).events) {
            const eventName = rawEvt && typeof rawEvt === "object" && typeof (rawEvt as { type?: unknown }).type === "string"
              ? (rawEvt as { type: string }).type
              : "";
            const parsed = parseDocAiGatewayEvent(eventName, rawEvt);
            if (parsed) yield parsed;
          }
          return;
        }
        const single = parseDocAiGatewayEvent("done", payload);
        if (single) yield single;
        return;
      }

      if (!response.body) {
        throw new DocAiGatewayError("gateway_empty_stream", "AI gateway returned an empty stream", true, false, 502);
      }
      yield* parseDocAiSseStream(response.body, signal);
    },
  };
}
