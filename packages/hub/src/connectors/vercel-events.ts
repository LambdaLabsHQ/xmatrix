import { createSignedJsonReceiver } from "./delivery-proof";
import { connectorEvent, record, safeUrl, sourceToken, text } from "./event-format";

/*
 * Vercel webhooks: `x-vercel-signature` is the HMAC-SHA1 of the body with the
 * webhook secret. A source is a project name.
 */

export const receiveVercelDelivery = createSignedJsonReceiver({
  name: "Vercel", secretField: "webhookSecret", proof: { header: "x-vercel-signature", hash: "SHA-1" },
}, (_, payload) => {
  const type = text(payload.type);
  if (!type.startsWith("deployment.")) return { ok: true, events: [] };
  const body = record(payload.payload);
  const deployment = record(body.deployment);
  const project = text(body.name) || text(deployment.name) || text(record(body.project).name);
  const url = safeUrl(record(body.links).deployment) ?? safeUrl(text(deployment.url) ? `https://${text(deployment.url)}` : "");
  const deploymentId = text(deployment.id);
  const verb = type.slice("deployment.".length);
  const target = text(body.target) || "preview";
  const factRank = verb === "created" ? 10 : verb === "building" || verb === "promoted" ? 20
    : verb === "succeeded" || verb === "ready" || verb === "error" || verb === "canceled" ? 30 : undefined;
  return { ok: true, events: [connectorEvent({
    eventId: `vercel:${text(payload.id) || `${deploymentId}:${type}`}`,
    ...(deploymentId ? { factKey: `deployment:${deploymentId}`, ...(factRank !== undefined ? { factRank } : {}) } : {}),
    sourceRef: `vercel:${sourceToken(project) || "*"}`,
    feature: verb === "error" || verb === "canceled" ? "failed" : verb === "succeeded" || verb === "ready" ? "succeeded" : "created",
    summary: `${project} ${target} deployment ${verb}`,
    provider: `Vercel · ${project || "deployment"}`, title: `${target} deployment ${verb}`, url,
  })] };
});
