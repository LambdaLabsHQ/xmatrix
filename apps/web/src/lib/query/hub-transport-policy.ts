import {
  decideHubHopError as mbtDecideHubHopError,
  decideHubHopResponse as mbtDecideHubHopResponse,
  decideHubRenewalOutcome as mbtDecideHubRenewalOutcome,
  planHubTransportAttempt as mbtPlanHubTransportAttempt,
} from "#mbt/lib_core";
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
  const plan = mbtPlanHubTransportAttempt({
    hasWindow: input.hasWindow,
    isStringInput: input.isStringInput,
    hasNonStringBody: input.hasNonStringBody,
    hasApiPath: input.hasApiPath,
    methodName: input.method,
    transport: input.transport ?? "",
    hasToken: input.hasToken,
    admitted: input.admitted,
    isExtension: input.isExtension,
    edgeAvailable: input.edgeAvailable,
    tokenExpired: input.tokenExpired,
  });
  if (plan.mode === "web") {
    return { mode: "web", reason: plan.reason as HubTransportIneligibleReason };
  }
  return {
    mode: "hub",
    transport: plan.transport as HubBearerTransport,
    preRenew: plan.preRenew,
    hops: plan.hops.length === 2 ? (["edge", "direct"] as const) : (["direct"] as const),
  };
}

/**
 * Pure outcome decision after a proactive or reactive session-token renewal.
 * Aborted renewals always terminate immediately with zero extra network hops.
 */
export function decideHubRenewalOutcome(result: HubRenewalResult): "proceed" | "fallback_web_and_notify" | "abort" {
  return mbtDecideHubRenewalOutcome(result) as "proceed" | "fallback_web_and_notify" | "abort";
}

/**
 * Pure decision when a Hub transport hop throws. Aborted requests and
 * non-idempotent commands never retry across hops after a lost response.
 */
export function decideHubHopError(input: {
  readonly transport: HubBearerTransport;
  readonly aborted: boolean;
}): "rethrow" | "next_hop" {
  return mbtDecideHubHopError(input.transport, input.aborted) as "rethrow" | "next_hop";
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
  const decision = mbtDecideHubHopResponse(
    input.hop,
    input.status,
    input.hasEdgeProxyMarker,
    input.isExtension,
    input.renewedAfter401,
  );
  if (decision.outcome === "fallback_web_and_notify") {
    return { outcome: "fallback_web_and_notify", status: decision.status === 426 ? 426 : 401 };
  }
  return { outcome: decision.outcome as "return_response" | "retry_after_401_renewal" | "disable_edge_and_next_hop" };
}
