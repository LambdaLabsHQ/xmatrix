import {
  evaluateClientCompatibility,
  parseClientCompatibilityIdentity,
  type ClientCompatibilityIdentity,
} from "@xmatrix/protocol";
import { RELAY_V2_MESSAGE_ATTACHMENT_PRODUCT_MEDIA_STREAM_PATH } from "@xmatrix/protocol/relay-v2/message-attachment";

export const APP_COMPATIBILITY_COOKIE = "xmatrix_app_compatibility";

export function serializeAppCompatibilityCookie(identity: ClientCompatibilityIdentity): string {
  return [
    identity.component,
    identity.version,
    String(identity.protocolVersion),
    identity.platform ?? "",
  ].map(encodeURIComponent).join("|");
}

export function parseAppCompatibilityCookie(value: string | undefined): ClientCompatibilityIdentity | undefined {
  if (!value || value.length > 256) return undefined;
  const parts = value.split("|");
  if (parts.length !== 4) return undefined;
  try {
    const identity = parseClientCompatibilityIdentity({
      component: decodeURIComponent(parts[0]!),
      version: decodeURIComponent(parts[1]!),
      protocolVersion: decodeURIComponent(parts[2]!),
      platform: decodeURIComponent(parts[3]!),
    });
    return identity?.component === "app" && evaluateClientCompatibility(identity).compatible
      ? identity
      : undefined;
  } catch {
    return undefined;
  }
}

const PUBLIC_HISTORY_PROXY_ROUTE_RE =
  /^\/api\/public\/(?:(?:pages|channels)\/[^/]+|spaces\/[^/]+\/(?:pages|channels)\/[^/]+)\/(?:history|revisions\/[^/]+)$/u;

export function appCompatibilityRequiredForProxyRoute(route: string): boolean {
  const pathname = new URL(route, "https://xmatrix.invalid").pathname;
  if (pathname.startsWith("/api/auth/")) return false;
  if (pathname.startsWith("/api/space-invites/")) return false;
  if (pathname === RELAY_V2_MESSAGE_ATTACHMENT_PRODUCT_MEDIA_STREAM_PATH) return false;
  if (PUBLIC_HISTORY_PROXY_ROUTE_RE.test(pathname)) return false;
  return true;
}
