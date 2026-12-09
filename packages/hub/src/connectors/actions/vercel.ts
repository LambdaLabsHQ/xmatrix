import { createDeclarativeGatewayActions } from "../gateway";
import { providerJson } from "../http";
import type { ConnectorAction } from "../provider";
import { vercelApiUrl } from "../vercel-api";

const DEPLOYMENT = /^dpl_[A-Za-z0-9]{8,64}$/u;

function api(credentials: Readonly<Record<string, string>>, path: string): URL {
  return vercelApiUrl(credentials, path);
}

const VERCEL_GATEWAY = createDeclarativeGatewayActions({
  providerId: "vercel",
  providerName: "Vercel",
  requires: ["accessToken|oauthToken"],
  resolveUrl: (credentials, path) => api(credentials, path),
  headers: credentials => ({ authorization: `Bearer ${credentials.oauthToken || credentials.accessToken}` }),
  recipes: [
    "Team scope (`teamId`) is injected automatically from the connected Vercel installation or configured `teamId`.",
    "Decrypted environment-variable secret endpoints are intentionally excluded from the gateway.",
  ],
  routes: [
    { method: "GET", pattern: "/v9/projects", effect: "read", summary: "List Vercel projects" },
    { method: "GET", pattern: "/v9/projects/{idOrName}", effect: "read", summary: "Read one Vercel project" },
    { method: "PATCH", pattern: "/v9/projects/{idOrName}", effect: "write", summary: "Update non-secret Vercel project settings" },
    { method: "GET", pattern: "/v9/projects/{idOrName}/domains", effect: "read", summary: "List domains attached to a project" },
    { method: "GET", pattern: "/v9/projects/{idOrName}/domains/{domain}", effect: "read", summary: "Read domain verification and routing status" },
    { method: "POST", pattern: "/v10/projects/{idOrName}/domains", effect: "write", snapshotPath: null, summary: "Attach a domain to a project" },
    { method: "DELETE", pattern: "/v9/projects/{idOrName}/domains/{domain}", effect: "write", summary: "Detach a domain from a project" },
    { method: "GET", pattern: "/v6/deployments", effect: "read", summary: "List deployments (`?projectId=...&state=ERROR&limit=20`)" },
    { method: "GET", pattern: "/v13/deployments/{id}", effect: "read", params: { id: DEPLOYMENT }, summary: "Read one deployment (`dpl_…`)" },
    { method: "POST", pattern: "/v13/deployments", effect: "write", snapshotPath: null, summary: "Trigger a new deployment" },
    { method: "PATCH", pattern: "/v12/deployments/{id}/cancel", effect: "write", params: { id: DEPLOYMENT }, snapshotPath: "/v13/deployments/{id}", summary: "Cancel an in-progress deployment" },
    { method: "GET", pattern: "/v3/deployments/{id}/events", effect: "read", params: { id: DEPLOYMENT }, summary: "Read deployment build log events" },
    { method: "GET", pattern: "/v2/aliases", effect: "read", summary: "List deployment aliases" },
  ],
});

export const VERCEL_ACTIONS: Record<string, ConnectorAction> = {
  ...VERCEL_GATEWAY,
  redeploy: {
    effect: "write",
    requires: ["accessToken|oauthToken"],
    parse: (statement) => DEPLOYMENT.test(statement.target) ? { deployment: statement.target }
      : "name a deployment id: @vercel:redeploy:dpl_…",
    async execute({ credentials }, input) {
      const headers = { authorization: `Bearer ${credentials.oauthToken || credentials.accessToken}` };
      const current = await providerJson(api(credentials, `v13/deployments/${encodeURIComponent(input.deployment!)}`), { headers });
      const created = await providerJson(api(credentials, "v13/deployments"), { method: "POST", headers,
        json: { name: current.name, deploymentId: input.deployment,
          ...(current.target === "production" ? { target: "production" } : {}) } });
      const url = typeof created.url === "string" ? `https://${created.url}` : undefined;
      return { summary: `Redeployed ${String(current.name ?? input.deployment)}`, ...(url ? { url } : {}) };
    },
  },
};
