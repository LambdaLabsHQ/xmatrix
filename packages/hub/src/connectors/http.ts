import { readBoundedStream, type AppConnectorRemedy } from "@xmatrix/protocol";

const TIMEOUT_MS = 10_000;
const MAX_RESPONSE_BYTES = 256 * 1024;
const MAX_TIMEOUT_MS = 60_000;
const MAX_LARGE_RESPONSE_BYTES = 4 * 1024 * 1024;
export const MAIL_SNAPSHOT_RESPONSE_BYTES = 48 * 1024 * 1024;

export class ProviderRequestError extends Error {
  constructor(
    readonly status: number,
    message: string,
    readonly failureKind: "http_status" | "response_too_large" | "proxy_contract" | "provider_status" | "message_contract" | "unclassified" = "unclassified",
    readonly retryAfterMs?: number,
    readonly providerErrorCode?: string,
  ) {
    super(message);
    this.name = "ProviderRequestError";
  }
}

function parseRetryAfterHeaderMs(raw: string | null): number | undefined {
  const trimmed = raw?.trim();
  if (!trimmed) return undefined;
  if (/^\d+(?:\.\d+)?$/u.test(trimmed)) {
    const ms = Math.round(Number(trimmed) * 1_000);
    return Number.isFinite(ms) && ms >= 0 ? ms : undefined;
  }
  const at = Date.parse(trimmed);
  return Number.isFinite(at) ? Math.max(0, at - Date.now()) : undefined;
}

export class ConnectorRemedy extends ProviderRequestError {
  constructor(status: number, message: string, readonly fix?: AppConnectorRemedy) {
    super(status, message);
    this.name = "ConnectorRemedy";
  }
}

export const providerTimeout = (error: unknown): ConnectorRemedy | undefined =>
  error instanceof Error && error.name === "TimeoutError" ? new ConnectorRemedy(504, "the provider did not answer in time") : undefined;

export function isPublicHttpsUrl(url: URL): boolean {
  const host = url.hostname;
  return url.protocol === "https:" && !/^\[|^\d+\.\d+\.\d+\.\d+$/u.test(host)
    && host !== "localhost" && !host.endsWith(".localhost") && !host.endsWith(".internal") && host.includes(".");
}

export function providerUrl(base: string, path = ""): URL {
  let url: URL;
  try { url = new URL(path, base.endsWith("/") ? base : `${base}/`); }
  catch { throw new ProviderRequestError(400, "Provider URL is invalid"); }
  if (!isPublicHttpsUrl(url)) throw new ProviderRequestError(400, "Provider URL must be a public https host");
  return url;
}

const errorPart = (value: unknown): string =>
  typeof value === "string" ? value
    : typeof (value as { message?: unknown } | undefined)?.message === "string" ? (value as { message: string }).message : "";

export async function providerJson(
  url: URL | string,
  init: RequestInit & {
    json?: unknown; timeoutMs?: number; maxBytes?: number; mailSnapshot?: boolean;
    describeError?: (payload: Record<string, unknown>) => string | undefined; rawText?: boolean;
  } = {},
): Promise<Record<string, unknown>> {
  const { json, describeError, timeoutMs = TIMEOUT_MS, maxBytes = MAX_RESPONSE_BYTES, mailSnapshot = false, rawText = false, ...rest } = init;
  const limit = Math.min(Math.max(maxBytes, 1), mailSnapshot ? MAIL_SNAPSHOT_RESPONSE_BYTES : MAX_LARGE_RESPONSE_BYTES);
  const timeout = AbortSignal.timeout(Math.min(Math.max(timeoutMs, 1), MAX_TIMEOUT_MS));
  const headers = new Headers(rest.headers);
  if (json !== undefined) headers.set("content-type", "application/json");
  headers.set("accept", headers.get("accept") ?? "application/json");
  headers.set("user-agent", "xMatrix-Connectors");
  const signal = rest.signal ? AbortSignal.any([rest.signal, timeout]) : timeout;
  const response = await fetch(url, { ...rest, headers, redirect: "manual", ...(json !== undefined ? { body: JSON.stringify(json) } : {}), signal });
  const bytes = await readBoundedStream(response.body, limit, () => new ProviderRequestError(502, "Provider response is too large", "response_too_large"),
    signal);
  const textBody = new TextDecoder().decode(bytes);
  let parsed: unknown = {};
  try { parsed = textBody ? JSON.parse(textBody) : {}; } catch { parsed = {}; }
  const payload = parsed && typeof parsed === "object" && !Array.isArray(parsed) ? parsed as Record<string, unknown> : { items: parsed };
  if (!response.ok) {
    const reason = describeError?.(payload)
      ?? [payload.message, payload.error, payload.error_description, payload.errorMessages, payload.errors]
        .map(v => Array.isArray(v) ? v.map(errorPart).filter(Boolean).join("; ") : errorPart(v))
        .find(Boolean)
      ?? response.statusText;
    const providerErrorCode = typeof payload.error === "string"
      ? payload.error
      : typeof (payload.error as { code?: unknown } | undefined)?.code === "string" ? String((payload.error as { code: string }).code) : undefined;
    throw new ProviderRequestError(
      response.status,
      `Provider returned ${response.status}${reason ? `: ${String(reason).slice(0, 200)}` : ""}`,
      "http_status",
      parseRetryAfterHeaderMs(response.headers.get("retry-after")),
      providerErrorCode,
    );
  }
  return rawText ? { text: textBody } : payload;
}
