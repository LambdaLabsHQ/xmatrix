import {
  directHubMethods as mbtDirectHubMethods,
  hubTransport as mbtHubTransport,
  hubTransportRoutes as mbtHubTransportRoutes,
  isEdgeHubRouteAllowed as mbtIsEdgeHubRouteAllowed,
  matchesHubTransportSegment as mbtMatchesHubTransportSegment,
  webProxyHubPath as mbtWebProxyHubPath,
} from "../src/generated/authority_mentions.js";

/**
 * Browser bearer transport. The app, the same-origin Worker and Hub CORS use
 * this same method/path decision. It never grants access to a resource.
 *
 * Only reads can try another transport after an ambiguous network failure.
 * Commands may obtain a new session after a definite refusal, but a lost
 * response does not mean the command was never committed.
 */
export const EDGE_HUB_PROXY_PREFIX = "/_hub";
export const EDGE_HUB_PROXY_HEADER = "x-xmatrix-edge-hub-proxy";

type Method = "GET" | "HEAD" | "POST" | "PATCH" | "PUT";
type Transport = "read" | "command" | "direct" | "stream";
type Rule = readonly [Method, Transport, string];

// A parameter matches one nonempty segment. No prefix or catch-all grants.
/** @testonly */
export const HUB_TRANSPORT_ROUTES: readonly Rule[] = mbtHubTransportRoutes().map(
  (entry) => [entry.httpMethod as Method, entry.transport as Transport, entry.path] as const,
);

/** Only relative Web proxy paths are candidates. Keep the original URL for cookie renewal. */
export function webProxyHubPath(url: string): string | undefined {
  return mbtWebProxyHubPath(url);
}

/** @testonly */
export function matchesHubTransportSegment(segment: string, actual: string): boolean {
  return mbtMatchesHubTransportSegment(segment, actual);
}

export function hubTransport(method: string, pathname: string): Transport | undefined {
  return mbtHubTransport(method, pathname) as Transport | undefined;
}

export function isEdgeHubRouteAllowed(method: string, pathname: string): boolean {
  return mbtIsEdgeHubRouteAllowed(method, pathname);
}

export function directHubMethods(pathname: string): string[] {
  return mbtDirectHubMethods(pathname);
}
