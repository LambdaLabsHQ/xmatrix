import type { hubTransport } from "@xmatrix/protocol/hub-transport";

export type HubTransportKind = ReturnType<typeof hubTransport>;
export type HubBearerTransport = "read" | "command" | "direct";
export type HubHopKind = "edge" | "direct";
export type HubRenewalResult = "renewed" | "failed" | "aborted";

export type HubTransportIneligibleReason =
  | "ssr"
  | "non_string_input"
  | "streaming_body"
  | "unmapped_path"
  | "non_bearer_transport"
  | "missing_token"
  | "unadmitted";

export type HubTransportPlan =
  | { readonly mode: "web"; readonly reason: HubTransportIneligibleReason }
  | {
      readonly mode: "hub";
      readonly transport: HubBearerTransport;
      readonly preRenew: boolean;
      readonly hops: readonly [HubHopKind] | readonly ["edge", "direct"];
    };

export type HubHopResponseDecision =
  | { readonly outcome: "return_response" }
  | { readonly outcome: "retry_after_401_renewal" }
  | { readonly outcome: "fallback_web_and_notify"; readonly status: 401 | 426 }
  | { readonly outcome: "disable_edge_and_next_hop" };

/**
 * Pure entry decision for `fetchWithHubTransport`. Returns either an explicit
 * Web-fallback reason or a finite, immutable bearer-transport hop plan.
 */
export function planHubTransportAttempt(input: {
  readonly hasWindow: boolean;
  readonly isStringInput: boolean;
  readonly hasNonStringBody: boolean;
  readonly hasApiPath: boolean;
  readonly method: string;
  readonly transport: HubTransportKind;
  readonly hasToken: boolean;
  readonly admitted: boolean;
  readonly isExtension: boolean;
  readonly edgeAvailable: boolean;
  readonly tokenExpired: boolean;
}): HubTransportPlan {
  if (!input.hasWindow) return { mode: "web", reason: "ssr" };
  if (!input.isStringInput) return { mode: "web", reason: "non_string_input" };
  if (input.hasNonStringBody) return { mode: "web", reason: "streaming_body" };
  if (!input.hasApiPath) return { mode: "web", reason: "unmapped_path" };
  if (!input.transport || input.transport === "stream" || (input.transport === "direct" && input.method !== "GET")) {
    return { mode: "web", reason: "non_bearer_transport" };
  }
  if (!input.hasToken) return { mode: "web", reason: "missing_token" };
  if (!input.admitted) return { mode: "web", reason: "unadmitted" };

  const useEdge = !input.isExtension && input.transport !== "direct" && input.edgeAvailable;
  return {
    mode: "hub",
    transport: input.transport,
    preRenew: !input.isExtension && input.tokenExpired,
    hops: useEdge ? (["edge", "direct"] as const) : (["direct"] as const),
  };
}

/**
 * Pure outcome decision after a proactive or reactive session-token renewal.
 * Aborted renewals always terminate immediately with zero extra network hops.
 */
export function decideHubRenewalOutcome(result: HubRenewalResult): "proceed" | "fallback_web_and_notify" | "abort" {
  if (result === "aborted") return "abort";
  if (result === "renewed") return "proceed";
  return "fallback_web_and_notify";
}

/**
 * Pure decision when a Hub transport hop throws. Aborted requests and
 * non-idempotent commands never retry across hops after a lost response.
 */
export function decideHubHopError(input: {
  readonly transport: HubBearerTransport;
  readonly aborted: boolean;
}): "rethrow" | "next_hop" {
  if (input.aborted || input.transport === "command") return "rethrow";
  return "next_hop";
}

/**
 * Pure decision for an HTTP response received on a bearer Hub hop.
 * Caps forced 401 renewal retries at one and preserves authoritative Hub 404/405.
 */
export function decideHubHopResponse(input: {
  readonly hop: HubHopKind;
  readonly status: number;
  readonly hasEdgeProxyMarker: boolean;
  readonly isExtension: boolean;
  readonly renewedAfter401: boolean;
}): HubHopResponseDecision {
  if (input.status === 401 && !input.renewedAfter401) {
    return { outcome: "retry_after_401_renewal" };
  }
  if (input.status === 401 || input.status === 426) {
    // The packaged proxy has no browser cookies. It would send the same
    // refusal back to the same Hub with the very same bearer.
    if (input.isExtension) return { outcome: "return_response" };
    return { outcome: "fallback_web_and_notify", status: input.status };
  }
  if (input.hop === "edge" && !input.hasEdgeProxyMarker && (input.status === 404 || input.status === 405)) {
    return { outcome: "disable_edge_and_next_hop" };
  }
  return { outcome: "return_response" };
}
