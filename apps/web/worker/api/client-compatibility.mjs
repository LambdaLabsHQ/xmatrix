import {
  CLIENT_COMPATIBILITY_HEADERS,
  CLIENT_COMPATIBILITY_PATH,
  clientCompatibilityHeaders,
  evaluateClientCompatibility,
  parseClientCompatibilityIdentity,
} from "@xmatrix/protocol";
import {
  APP_COMPATIBILITY_COOKIE,
  HUB_TRANSPORT_HEADER,
  appendServerTiming,
  fetchEdgeHub,
  formatHubServerTiming,
} from "../../edge-hub-proxy.mjs";
import { createHeadersCookieWriter, getRuntimeEnvVar } from "../request-context.mjs";
import { FIRST_PARTY_COOKIE_OPTIONS, resolveWorkerHubOrigin } from "./native-session-core.mjs";

const MAX_RESPONSE_BYTES = 16 * 1024;

export function serializeAppCompatibilityCookie(identity) {
  return [
    identity.component,
    identity.version,
    String(identity.protocolVersion),
    identity.platform ?? "",
  ].map(encodeURIComponent).join("|");
}

export async function handleClientCompatibilityRoute(request, env, options = {}) {
  if (request.method.toUpperCase() !== "POST") {
    return Response.json({ error: "Method not allowed" }, { status: 405 });
  }
  const identity = parseClientCompatibilityIdentity(await request.json().catch(() => null));
  if (!identity || identity.component !== "app") {
    return Response.json(evaluateClientCompatibility(identity), {
      status: 426,
      headers: { "cache-control": "private, no-store" },
    });
  }
  if (
    env?.NEXT_PUBLIC_XMATRIX_E2E_COMPATIBILITY_FIXTURE === "1" ||
    getRuntimeEnvVar("NEXT_PUBLIC_XMATRIX_E2E_COMPATIBILITY_FIXTURE") === "1"
  ) {
    return Response.json(evaluateClientCompatibility(identity), {
      headers: { "cache-control": "private, no-store" },
    });
  }

  const startedAt = Date.now();
  try {
    const hop = await fetchEdgeHub(
      env,
      new URL(CLIENT_COMPATIBILITY_PATH, resolveWorkerHubOrigin(env)).toString(),
      {
        method: "GET",
        headers: clientCompatibilityHeaders(identity),
        cache: "no-store",
        signal: AbortSignal.timeout(15_000),
      },
      { idempotentFallback: true, ...(options.fetch ? { fetch: options.fetch } : {}) },
    );
    const upstream = hop.response;
    const body = await upstream.arrayBuffer();
    if (body.byteLength > MAX_RESPONSE_BYTES) {
      throw new Error("Compatibility response is oversized");
    }
    const headers = new Headers({
      "content-type": upstream.headers.get("content-type") || "application/json",
      "cache-control": "private, no-store",
      vary: Object.values(CLIENT_COMPATIBILITY_HEADERS).join(", "),
      [HUB_TRANSPORT_HEADER]: hop.transport,
    });
    appendServerTiming(
      headers,
      formatHubServerTiming({
        phase: "web-compat",
        totalMs: Date.now() - startedAt,
        hubDurationMs: hop.hubDurationMs,
        transport: hop.transport,
        placement: hop.placement,
      }),
    );
    const cookieWriter = createHeadersCookieWriter(headers);
    if (upstream.ok) {
      cookieWriter.set(
        APP_COMPATIBILITY_COOKIE,
        serializeAppCompatibilityCookie(identity),
        FIRST_PARTY_COOKIE_OPTIONS,
      );
    } else {
      cookieWriter.set(APP_COMPATIBILITY_COOKIE, "", {
        ...FIRST_PARTY_COOKIE_OPTIONS,
        maxAge: 0,
      });
    }
    return new Response(body, { status: upstream.status, headers });
  } catch {
    return Response.json(
      {
        compatible: false,
        code: "compatibility_check_unavailable",
        error: "The xMatrix compatibility service is unavailable.",
        retryable: true,
      },
      { status: 503, headers: { "cache-control": "private, no-store" } },
    );
  }
}
