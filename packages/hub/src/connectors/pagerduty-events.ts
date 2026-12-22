import { createSignedJsonReceiver } from "./delivery-proof";
import { connectorEvent, okEvents, record, safeUrl, sourceToken, text } from "./event-format";

export const receivePagerDutyDelivery = createSignedJsonReceiver(
  { name: "PagerDuty", secretField: "webhookSecret", proof: { header: "x-pagerduty-signature", prefix: "v1=" } },
  (_, payload) => {
    const event = record(payload.event), type = text(event.event_type);
    if (!type.startsWith("incident.")) return okEvents();
    const data = record(event.data), service = record(data.service);
    const verb = type.slice("incident.".length).replace(/_/gu, " ");
    const title = `#${text(data.number)} ${verb} — ${text(data.title)}`;
    return okEvents(connectorEvent({
      eventId: `pagerduty:${text(event.id) || `${text(data.id)}:${type}:${text(event.occurred_at)}`}`,
      sourceRef: `pagerduty:${sourceToken(service.id) || "*"}`,
      feature: ["triggered", "acknowledged", "resolved"].includes(verb) ? verb : "updated",
      summary: `Incident ${title}`,
      provider: `PagerDuty · ${text(service.summary) || "incident"}`,
      title,
      url: safeUrl(data.html_url),
      details: [text(data.urgency) ? `Urgency: ${text(data.urgency)}` : undefined],
    }));
  },
);
