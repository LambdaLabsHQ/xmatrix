import { createSignedJsonReceiver } from "./delivery-proof";
import { connectorEvent, excerpt, lowerHeader, okEvents, record, safeUrl, sourceToken, text } from "./event-format";

const ISSUE_FEATURES: Record<string, string> = {
  created: "issue.created", resolved: "issue.resolved", unresolved: "issue.regressed",
  assigned: "issue.assigned", ignored: "issue.ignored", archived: "issue.ignored",
};

export const receiveSentryDelivery = createSignedJsonReceiver({
  name: "Sentry", secretField: "clientSecret", proof: { header: "sentry-hook-signature" },
}, (delivery, payload) => {
  const resource = lowerHeader(delivery.headers, "sentry-hook-resource"), action = text(payload.action), data = record(payload.data);
  const requestId = lowerHeader(delivery.headers, "request-id") || `${resource}:${action}:${lowerHeader(delivery.headers, "sentry-hook-timestamp")}`;
  const emit = (project: string | undefined, fields: Omit<Parameters<typeof connectorEvent>[0], "eventId" | "sourceRef">) =>
    okEvents(connectorEvent({ eventId: `sentry:${requestId}`, sourceRef: `sentry:${project || "*"}`, ...fields }));
  if (resource === "issue" && ISSUE_FEATURES[action]) {
    const issue = record(data.issue), project = sourceToken(record(issue.project).slug);
    return emit(project, {
      feature: ISSUE_FEATURES[action]!, provider: `Sentry · ${project || "issue"}`,
      summary: `${text(issue.shortId) || "Issue"} ${action}: ${text(issue.title)}`,
      title: `${text(issue.shortId)} ${action} — ${text(issue.title)}`,
      url: safeUrl(issue.permalink) ?? safeUrl(issue.web_url),
      details: [
        text(issue.culprit) ? `\`${text(issue.culprit).replace(/`/gu, "'").slice(0, 200)}\`` : undefined,
        text(issue.level) ? `Level: ${text(issue.level)}` : undefined,
      ],
    });
  }
  if (resource === "event_alert") {
    const event = record(data.event), rule = text(data.triggered_rule), project = sourceToken(event.project_slug ?? record(event.project).slug);
    return emit(project, {
      feature: "alert", provider: `Sentry · alert${project ? ` · ${project}` : ""}`,
      summary: `Alert ${rule}: ${text(event.title)}`, title: `${rule ? `${rule} — ` : ""}${text(event.title)}`,
      url: safeUrl(event.web_url) ?? safeUrl(event.issue_url),
    });
  }
  if (resource === "metric_alert") {
    const title = text(data.description_title) || text(record(data.metric_alert).title) || "Metric alert";
    return emit(undefined, {
      feature: "alert", provider: "Sentry · metric alert", summary: `Metric alert ${action}: ${title}`,
      title: `${action} — ${title}`, url: safeUrl(data.web_url), details: [excerpt(data.description_text, 400)],
    });
  }
  if (resource === "comment") {
    const project = sourceToken(data.project_slug), title = `Comment ${action} on issue ${text(data.issue_id)}`;
    return emit(project, {
      feature: "comment", provider: `Sentry · comment${project ? ` · ${project}` : ""}`,
      summary: title, title, url: safeUrl(record(data.issue).permalink), details: [excerpt(data.comment)],
    });
  }
  return { ok: true, events: [] };
});
