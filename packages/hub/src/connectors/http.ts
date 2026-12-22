import { readBoundedStream, type AppConnectorRemedy } from "@xmatrix/protocol";

/*
 * Outbound provider calls for connector actions. Bounded in time and size,
 * HTTPS only, and never to an address literal, so a configured base URL cannot
 * turn an action into a request to an internal host.
 */

const TIMEOUT_MS = 10_000;
const MAX_RESPONSE_BYTES = 256 * 1024;

export class ProviderRequestError extends Error {
  constructor(readonly status: number, message: string,
    readonly failureKind: "http_status" | "response_too_large" | "proxy_contract" | "provider_status" | "message_contract" | "unclassified" = "unclassified",
    readonly retryAfterMs?: number,
    readonly providerErrorCode?: string) {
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
  if (!Number.isFinite(at)) return undefined;
  return Math.max(0, at - Date.now());
}

/** A failure the Hub words itself to say what to do next, such as signing in
 * again. It carries no provider data, so a private call records it unmasked,
 * and `fix` lets the page offer that next step where the failure shows. */
export class ConnectorRemedy extends ProviderRequestError {
  constructor(status: number, message: string, readonly fix?: AppConnectorRemedy) {
    super(status, message);
    this.name = "ConnectorRemedy";
  }
}

/** A provider call that outran its time bound, as the connector failure it is: the Hub words it,
 * it carries no provider data, and it is not an xMatrix fault, so it is never reported as one. */
export function providerTimeout(error: unknown): ConnectorRemedy | undefined {
  return error instanceof Error && error.name === "TimeoutError"
    ? new ConnectorRemedy(504, "the provider did not answer in time") : undefined;
}

export function providerUrl(base: string, path = ""): URL {
  let url: URL;
  try {
    url = new URL(path, base.endsWith("/") ? base : `${base}/`);
  } catch {
    throw new ProviderRequestError(400, "Provider URL is invalid");
  }
  if (!isPublicHttpsUrl(url)) throw new ProviderRequestError(400, "Provider URL must be a public https host");
  return url;
}

/** Whether a URL is https on a named public host: never an address literal, localhost or an internal name. */
export function isPublicHttpsUrl(url: URL): boolean {
  const host = url.hostname;
  return url.protocol === "https:" && !/^\[|^\d+\.\d+\.\d+\.\d+$/u.test(host) && host !== "localhost" &&
    !host.endsWith(".localhost") && !host.endsWith(".internal") && host.includes(".");
}

/*
 * A provider that does its own slow work per call, such as a Lighthouse run, may wait up to this long and
 * answer up to this much; a Lighthouse report cannot be trimmed per audit and runs to a few hundred KB.
 */
const MAX_TIMEOUT_MS = 60_000;
const MAX_LARGE_RESPONSE_BYTES = 4 * 1024 * 1024;
/*
 * One whole email as Gmail's base64url `raw`, read so an approved draft is sent exactly as it was checked:
 * Gmail caps a message at 25 MB, which base64 MIME and the base64url envelope grow to about 45 MB.
 */
export const MAIL_SNAPSHOT_RESPONSE_BYTES = 48 * 1024 * 1024;

export async function providerJson(url: URL | string, init: RequestInit & { json?: unknown; timeoutMs?: number; maxBytes?: number;
  mailSnapshot?: boolean; describeError?: (payload: Record<string, unknown>) => string | undefined;
  /** Answer `{ text }` with the successful body as received, for a provider that may stream it (MCP's SSE). */
  rawText?: boolean } = {}):
  Promise<Record<string, unknown>> {
  const { json, describeError, timeoutMs = TIMEOUT_MS, maxBytes = MAX_RESPONSE_BYTES, mailSnapshot = false, rawText = false, ...rest } = init;
  const limit = Math.min(Math.max(maxBytes, 1), mailSnapshot ? MAIL_SNAPSHOT_RESPONSE_BYTES : MAX_LARGE_RESPONSE_BYTES);
  const timeout = AbortSignal.timeout(Math.min(Math.max(timeoutMs, 1), MAX_TIMEOUT_MS));
  const headers = new Headers(rest.headers);
  if (json !== undefined) headers.set("content-type", "application/json");
  headers.set("accept", headers.get("accept") ?? "application/json");
  headers.set("user-agent", "xMatrix-Connectors");
  const signal = rest.signal ? AbortSignal.any([rest.signal, timeout]) : timeout;
  const response = await fetch(url, { ...rest, headers, redirect: "manual",
    ...(json !== undefined ? { body: JSON.stringify(json) } : {}), signal });
  const bytes = await readBoundedStream(response.body, limit,
    () => new ProviderRequestError(502, "Provider response is too large", "response_too_large"), signal);
  const textBody = new TextDecoder().decode(bytes);
  let parsed: unknown = {};
  try { parsed = textBody ? JSON.parse(textBody) : {}; } catch { parsed = {}; }
  const payload = parsed && typeof parsed === "object" && !Array.isArray(parsed)
    ? parsed as Record<string, unknown> : { items: parsed };
  if (!response.ok) {
    const reason = describeError?.(payload) ?? [payload.message, payload.error, payload.error_description, payload.errorMessages, payload.errors]
      .map((value) => Array.isArray(value) ? value.map((item) => typeof item === "string" ? item
        : typeof (item as { message?: unknown })?.message === "string" ? (item as { message: string }).message : "")
        .filter(Boolean).join("; ") : typeof value === "string" ? value
        // Google APIs answer `{ "error": { "message": … } }`.
        : typeof (value as { message?: unknown } | undefined)?.message === "string" ? (value as { message: string }).message : "")
      .find(Boolean) ?? response.statusText;
    const retryAfterMs = parseRetryAfterHeaderMs(response.headers.get("retry-after"));
    const providerErrorCode = typeof payload.error === "string"
      ? payload.error
      : typeof (payload.error as { code?: unknown } | undefined)?.code === "string"
        ? String((payload.error as { code: string }).code)
        : undefined;
    throw new ProviderRequestError(
      response.status,
      `Provider returned ${response.status}${reason ? `: ${String(reason).slice(0, 200)}` : ""}`,
      "http_status",
      retryAfterMs,
      providerErrorCode,
    );
  }
  return rawText ? { text: textBody } : payload;
}
