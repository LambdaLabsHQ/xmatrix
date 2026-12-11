import type { ConnectorEvent } from "./provider";
import { createSignedJsonReceiver } from "./delivery-proof";
import { connectorEvent, excerpt, lowerHeader, oneLine, record, safeUrl, sourceToken, text } from "./event-format";

/*
 * GitLab project and group webhooks: `X-Gitlab-Token` echoes the secret token
 * the admin pasted into GitLab (the Hub generated it). A source is the
 * project's `path_with_namespace`.
 */

function commits(payload: Record<string, unknown>): string[] {
  const list = Array.isArray(payload.commits) ? payload.commits.slice(0, 5) : [];
  return list.map((commit) => {
    const value = record(commit);
    return `- ${text(value.id).slice(0, 8)} ${oneLine(text(value.title) || text(value.message), 120)}`;
  });
}

export const receiveGitLabDelivery = createSignedJsonReceiver({
  name: "GitLab", secretField: "webhookToken", proof: { header: "x-gitlab-token", token: true },
}, (delivery, payload) => {
  const kind = text(payload.object_kind);
  const project = record(payload.project);
  const path = sourceToken(project.path_with_namespace);
  const attributes = record(payload.object_attributes);
  const deliveryId = lowerHeader(delivery.headers, "x-gitlab-event-uuid") ||
    lowerHeader(delivery.headers, "x-gitlab-webhook-uuid") || `${kind}:${text(attributes.id)}:${text(attributes.updated_at)}`;
  const base = { eventId: `gitlab:${deliveryId}`, sourceRef: `gitlab:${path || "*"}` };
  const provider = `GitLab · ${text(project.path_with_namespace) || "project"}`;
  const events: ConnectorEvent[] = [];
  if (kind === "merge_request") {
    const url = safeUrl(attributes.url);
    const action = text(attributes.action) || text(attributes.state);
    events.push(connectorEvent({ ...base, feature: "merge_requests",
      summary: `!${text(attributes.iid)} ${action}: ${text(attributes.title)}`,
      provider, title: `!${text(attributes.iid)} ${action} — ${text(attributes.title)}`, url,
      details: [`${text(attributes.source_branch)} → ${text(attributes.target_branch)}`] }));
  } else if (kind === "push" || kind === "tag_push") {
    const ref = text(payload.ref).replace(/^refs\/(heads|tags)\//u, "");
    const count = Number(payload.total_commits_count) || 0;
    const url = safeUrl(project.web_url);
    events.push(connectorEvent({ ...base, feature: "pushes",
      summary: `${text(payload.user_username) || "Someone"} pushed ${count} commit(s) to ${ref}`,
      provider, title: `${text(payload.user_username)} pushed ${count} commit(s) to ${ref}`, url,
      details: commits(payload) }));
  } else if (kind === "pipeline") {
    const status = text(attributes.status);
    if (!["success", "failed", "canceled"].includes(status)) return { ok: true, events: [] };
    const url = safeUrl(attributes.url) ?? safeUrl(`${text(project.web_url)}/-/pipelines/${text(attributes.id)}`);
    const pipelineId = text(attributes.id);
    events.push(connectorEvent({ ...base, feature: "pipelines",
      ...(pipelineId ? { factKey: `pipeline:${path || "*"}:${pipelineId}` } : {}),
      summary: `Pipeline ${status} on ${text(attributes.ref)}`,
      provider, title: `Pipeline #${pipelineId} ${status} on ${text(attributes.ref)}`, url }));
  } else if (kind === "issue" || kind === "work_item") {
    const url = safeUrl(attributes.url);
    const action = text(attributes.action) || text(attributes.state);
    events.push(connectorEvent({ ...base, feature: "issues",
      summary: `#${text(attributes.iid)} ${action}: ${text(attributes.title)}`,
      provider, title: `#${text(attributes.iid)} ${action} — ${text(attributes.title)}`, url,
      details: [action === "open" ? excerpt(attributes.description) : undefined] }));
  } else if (kind === "note") {
    const url = safeUrl(attributes.url);
    const target = text(attributes.noteable_type);
    events.push(connectorEvent({ ...base, feature: "comments",
      summary: `${text(record(payload.user).username)} commented on ${target}`,
      provider, title: `${text(record(payload.user).username)} commented on ${target}`, url,
      details: [excerpt(attributes.note)] }));
  } else if (kind === "release") {
    const url = safeUrl(payload.url);
    const releaseAction = text(payload.action);
    const releaseKey = text(payload.id) || text(payload.tag) || text(payload.name);
    const releaseRank = releaseAction === "create" ? 10 : releaseAction === "update" ? 20 : releaseAction === "delete" ? 30 : undefined;
    events.push(connectorEvent({ ...base, feature: "releases",
      ...(releaseKey ? { factKey: `release:${path || "*"}:${releaseKey.toLowerCase()}`, ...(releaseRank !== undefined ? { factRank: releaseRank } : {}) } : {}),
      summary: `Release ${releaseAction}: ${text(payload.name) || text(payload.tag)}`,
      provider, title: `Release ${releaseAction} — ${text(payload.name) || text(payload.tag)}`, url }));
  }
  return { ok: true, events };
});
