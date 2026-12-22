import { createSignedJsonReceiver } from "./delivery-proof";
import { connectorEvent, okEvents, record, safeUrl, sourceToken, text } from "./event-format";

const VERB_RANK: Record<string, number> = {
  created: 10, building: 20, promoted: 20, succeeded: 30, ready: 30, error: 30, canceled: 30,
};

export const receiveVercelDelivery = createSignedJsonReceiver(
  { name: "Vercel", secretField: "webhookSecret", proof: { header: "x-vercel-signature", hash: "SHA-1" } },
  (_, payload) => {
    const type = text(payload.type);
    if (!type.startsWith("deployment.")) return okEvents();
    const body = record(payload.payload), deployment = record(body.deployment);
    const project = text(body.name) || text(deployment.name) || text(record(body.project).name);
    const deploymentId = text(deployment.id), verb = type.slice("deployment.".length), target = text(body.target) || "preview";
    const factRank = VERB_RANK[verb];
    return okEvents(connectorEvent({
      eventId: `vercel:${text(payload.id) || `${deploymentId}:${type}`}`,
      ...(deploymentId ? { factKey: `deployment:${deploymentId}`, ...(factRank !== undefined ? { factRank } : {}) } : {}),
      sourceRef: `vercel:${sourceToken(project) || "*"}`,
      feature: verb === "error" || verb === "canceled" ? "failed" : verb === "succeeded" || verb === "ready" ? "succeeded" : "created",
      summary: `${project} ${target} deployment ${verb}`,
      provider: `Vercel · ${project || "deployment"}`,
      title: `${target} deployment ${verb}`,
      url: safeUrl(record(body.links).deployment) ?? safeUrl(text(deployment.url) ? `https://${text(deployment.url)}` : ""),
    }));
  },
);
