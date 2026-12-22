import { createSignedJsonReceiver } from "./delivery-proof";
import { connectorEvent, excerpt, lowerHeader, okEvents, record, safeUrl, sourceToken, text } from "./event-format";

const MAX_AGE_MS = 60_000;
const VERBS: Record<string, string> = { create: "created", update: "updated", remove: "removed" };
const ENTITIES: Record<string, "project" | "projectUpdate" | "cycle"> = {
  Project: "project", ProjectUpdate: "projectUpdate", Cycle: "cycle",
};

export const receiveLinearDelivery = createSignedJsonReceiver(
  { name: "Linear", secretField: "signingSecret", proof: { header: "linear-signature" } },
  (delivery, payload, now) => {
    const sent = Number(payload.webhookTimestamp);
    if (!Number.isSafeInteger(sent) || sent <= 0 || Math.abs(now - sent) > MAX_AGE_MS) {
      return { ok: false, status: 401, error: "Stale Linear delivery" };
    }
    const type = text(payload.type), action = text(payload.action), data = record(payload.data);
    const eventId = `linear:${lowerHeader(delivery.headers, "linear-delivery") || `${type}:${text(data.id)}:${action}:${sent}`}`;
    const verb = VERBS[action] ?? action, url = safeUrl(data.url) ?? safeUrl(payload.url);
    if (type === "Issue") {
      const team = sourceToken(record(data.team).key || text(data.identifier).split("-")[0]);
      const state = text(record(data.state).name);
      return okEvents(connectorEvent({
        eventId, sourceRef: `linear:${team || "*"}`, feature: "issue",
        subject: { entity: "issue", id: text(data.id) },
        summary: `${text(data.identifier)} ${verb}: ${text(data.title)}`,
        provider: `Linear · ${team.toUpperCase() || "issue"}`,
        title: `${text(data.identifier)} ${verb} — ${text(data.title)}`, url,
        details: [state ? `State: ${state}` : undefined, action === "create" ? excerpt(data.description) : undefined],
      }));
    }
    if (type === "Comment") {
      const issue = record(data.issue), team = sourceToken(record(issue.team).key || text(issue.identifier).split("-")[0]);
      return okEvents(connectorEvent({
        eventId, sourceRef: `linear:${team || "*"}`, feature: "comment",
        subject: { entity: "comment", id: text(data.id) },
        summary: `Comment ${verb} on ${text(issue.identifier) || "an issue"}`,
        provider: `Linear · ${team.toUpperCase() || "comment"}`,
        title: `Comment ${verb} on ${text(issue.identifier)} ${text(issue.title)}`.trim(), url,
        details: [action === "remove" ? undefined : excerpt(data.body)],
      }));
    }
    if (ENTITIES[type]) {
      const name = text(data.name) || text(record(data.project).name) || type;
      return okEvents(connectorEvent({
        eventId, sourceRef: "linear:*", feature: "project",
        subject: { entity: ENTITIES[type]!, id: text(data.id) },
        summary: `${type} ${verb}: ${name}`, provider: "Linear", title: `${type} ${verb} — ${name}`, url,
        details: [type === "ProjectUpdate" ? excerpt(data.body) : undefined],
      }));
    }
    return okEvents();
  },
);
