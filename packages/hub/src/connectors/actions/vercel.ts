import { createDeclarativeGatewayActions, gatewayRoutes } from "../gateway";
import { providerJson } from "../http";
import type { ConnectorAction } from "../provider";
import { vercelApiUrl } from "../vercel-api";

const DEPLOYMENT = /^dpl_[A-Za-z0-9]{8,64}$/u;

const VERCEL_GATEWAY = createDeclarativeGatewayActions({
  providerId: "vercel",
  providerName: "Vercel",
  requires: ["accessToken|oauthToken"],
  resolveUrl: vercelApiUrl,
  headers: credentials => ({ authorization: `Bearer ${credentials.oauthToken || credentials.accessToken}` }),
  recipes: [
    "Team scope (`teamId`) is injected automatically from the connected Vercel installation or configured `teamId`.",
    "Decrypted environment-variable secret endpoints are intentionally excluded from the gateway.",
  ],
  routes: gatewayRoutes([
    ["/v9/projects", "List Vercel projects"],
    ["/v9/projects/{idOrName}", "Read one Vercel project"],
    ["PATCH", "/v9/projects/{idOrName}", "write", "Update non-secret Vercel project settings"],
    ["/v9/projects/{idOrName}/domains", "List domains attached to a project"],
    ["/v9/projects/{idOrName}/domains/{domain}", "Read domain verification and routing status"],
    ["POST", "/v10/projects/{idOrName}/domains", "write", "Attach a domain to a project", { snapshotPath: null }],
    ["DELETE", "/v9/projects/{idOrName}/domains/{domain}", "write", "Detach a domain from a project"],
    ["/v6/deployments", "List deployments (`?projectId=...&state=ERROR&limit=20`)"],
    ["/v13/deployments/{id}", "Read one deployment (`dpl_…`)", { params: { id: DEPLOYMENT } }],
    ["POST", "/v13/deployments", "write", "Trigger a new deployment", { snapshotPath: null }],
    ["PATCH", "/v12/deployments/{id}/cancel", "write", "Cancel an in-progress deployment",
      { params: { id: DEPLOYMENT }, snapshotPath: "/v13/deployments/{id}" }],
    ["/v3/deployments/{id}/events", "Read deployment build log events", { params: { id: DEPLOYMENT } }],
    ["/v2/aliases", "List deployment aliases"],
  ]),
});

export const VERCEL_ACTIONS: Record<string, ConnectorAction> = {
  ...VERCEL_GATEWAY,
  redeploy: {
    effect: "write", requires: ["accessToken|oauthToken"],
    parse: s => DEPLOYMENT.test(s.target) ? { deployment: s.target } : "name a deployment id: @vercel:redeploy:dpl_…",
    async execute({ credentials }, input) {
      const headers = { authorization: `Bearer ${credentials.oauthToken || credentials.accessToken}` };
      const current = await providerJson(vercelApiUrl(credentials, `v13/deployments/${encodeURIComponent(input.deployment!)}`), { headers });
      const created = await providerJson(vercelApiUrl(credentials, "v13/deployments"), {
        method: "POST", headers,
        json: { name: current.name, deploymentId: input.deployment, ...(current.target === "production" ? { target: "production" } : {}) },
      });
      return {
        summary: `Redeployed ${String(current.name ?? input.deployment)}`,
        ...(typeof created.url === "string" ? { url: `https://${created.url}` } : {}),
      };
    },
  },
};
