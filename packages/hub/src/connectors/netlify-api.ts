import { createDeclarativeGatewayActions } from "./gateway";
import { providerJson, ProviderRequestError, providerUrl } from "./http";
import type { ConnectorAction } from "./provider";

export const NETLIFY_ACTIONS: Record<string, ConnectorAction> = createDeclarativeGatewayActions({
  providerId: "netlify",
  providerName: "Netlify",
  requires: ["oauthToken"],
  resolveUrl: (_credentials, path) => providerUrl("https://api.netlify.com", path),
  headers: credentials => ({ authorization: `Bearer ${credentials.oauthToken}` }),
  recipes: [
    "Environment-variable secret endpoints (`/env`) are excluded from the gateway.",
  ],
  routes: [
    { method: "GET", pattern: "/api/v1/sites", effect: "read", summary: "List Netlify sites" },
    { method: "GET", pattern: "/api/v1/sites/{site_id}", effect: "read", summary: "Read one Netlify site" },
    { method: "GET", pattern: "/api/v1/sites/{site_id}/deploys", effect: "read", summary: "List deploys for a site" },
    { method: "POST", pattern: "/api/v1/sites/{site_id}/builds", effect: "write", snapshotPath: "/api/v1/sites/{site_id}", summary: "Trigger a new site build" },
    { method: "GET", pattern: "/api/v1/deploys/{deploy_id}", effect: "read", summary: "Read one deploy status and summary" },
    { method: "POST", pattern: "/api/v1/deploys/{deploy_id}/cancel", effect: "write", snapshotPath: "/api/v1/deploys/{deploy_id}", summary: "Cancel an active deploy" },
    { method: "POST", pattern: "/api/v1/sites/{site_id}/deploys/{deploy_id}/restore", effect: "write", snapshotPath: "/api/v1/deploys/{deploy_id}", summary: "Roll back / restore a deploy" },
  ],
});

/** OAuth acceptance is verified with Netlify's read-only current-user endpoint. */
export async function verifyNetlify(credentials: Readonly<Record<string, string>>): Promise<void> {
  // Existing connections that only receive signed webhooks do not have an API token.
  if (!credentials.oauthToken) return;
  const user = await providerJson("https://api.netlify.com/api/v1/user", {
    headers: { authorization: `Bearer ${credentials.oauthToken}` },
  });
  if (typeof user.id !== "string" || !user.id) {
    throw new ProviderRequestError(502, "Netlify did not return an authenticated account");
  }
}
