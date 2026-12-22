import { createSignedJsonReceiver } from "./delivery-proof";
import { connectorEvent, excerpt, lowerHeader, okEvents, record, safeUrl, sourceToken, text } from "./event-format";

const withoutAccounts = (body: unknown): string => text(body).replace(/\[~[^\]\r\n]{1,200}\]/gu, "@user");

function browseUrl(issue: Record<string, unknown>): string | undefined {
  const self = safeUrl(issue.self), key = text(issue.key);
  return self && key ? safeUrl(`${new URL(self).origin}/browse/${encodeURIComponent(key)}`) : undefined;
}

export const receiveJiraDelivery = createSignedJsonReceiver(
  { name: "Jira", secretField: "webhookSecret", proof: { header: "x-hub-signature", prefix: "sha256=" } },
  (delivery, payload) => {
    const event = text(payload.webhookEvent), issue = record(payload.issue), fields = record(issue.fields);
    const summary = withoutAccounts(fields.summary);
    const project = sourceToken(record(fields.project).key || text(issue.key).split("-")[0]);
    const base = {
      eventId: `jira:${lowerHeader(delivery.headers, "x-atlassian-webhook-identifier") || `${event}:${text(issue.id)}:${text(payload.timestamp)}`}`,
      sourceRef: `jira:${project || "*"}`,
      provider: `Jira · ${project.toUpperCase() || "issue"}`,
      url: browseUrl(issue),
    };
    if (event.startsWith("jira:issue_")) {
      const verb = event.slice("jira:issue_".length), status = text(record(fields.status).name);
      return okEvents(connectorEvent({
        ...base, feature: "issues",
        summary: `${text(issue.key)} ${verb}: ${summary}`,
        title: `${text(issue.key)} ${verb} — ${summary}`,
        details: [status ? `Status: ${withoutAccounts(status)}` : undefined],
      }));
    }
    if (event.startsWith("comment_")) {
      const verb = event.slice("comment_".length);
      return okEvents(connectorEvent({
        ...base, feature: "comments",
        summary: `Comment ${verb} on ${text(issue.key)}`,
        title: `Comment ${verb} on ${text(issue.key)} ${summary}`.trim(),
        details: [verb === "deleted" ? undefined : excerpt(withoutAccounts(record(payload.comment).body))],
      }));
    }
    return okEvents();
  },
);
