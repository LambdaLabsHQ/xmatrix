import { createSignedJsonReceiver } from "./delivery-proof";
import { connectorEvent, excerpt, lowerHeader, okEvents, oneLine, record, safeUrl, sourceToken, text } from "./event-format";

const commits = (payload: Record<string, unknown>): string[] =>
  (Array.isArray(payload.commits) ? payload.commits.slice(0, 5) : []).map((commit) => {
    const value = record(commit);
    return `- ${text(value.id).slice(0, 8)} ${oneLine(text(value.title) || text(value.message), 120)}`;
  });

export const receiveGitLabDelivery = createSignedJsonReceiver({
  name: "GitLab", secretField: "webhookToken", proof: { header: "x-gitlab-token", token: true },
}, (delivery, payload) => {
  const kind = text(payload.object_kind), project = record(payload.project), path = sourceToken(project.path_with_namespace);
  const attr = record(payload.object_attributes);
  const deliveryId = lowerHeader(delivery.headers, "x-gitlab-event-uuid") || lowerHeader(delivery.headers, "x-gitlab-webhook-uuid")
    || `${kind}:${text(attr.id)}:${text(attr.updated_at)}`;
  const emit = (fields: Omit<Parameters<typeof connectorEvent>[0], "eventId" | "sourceRef" | "provider">) => okEvents(connectorEvent({
    eventId: `gitlab:${deliveryId}`, sourceRef: `gitlab:${path || "*"}`,
    provider: `GitLab · ${text(project.path_with_namespace) || "project"}`, ...fields,
  }));
  if (kind === "merge_request" || kind === "issue" || kind === "work_item") {
    const isMr = kind === "merge_request", action = text(attr.action) || text(attr.state);
    const label = `${isMr ? "!" : "#"}${text(attr.iid)} ${action}`;
    return emit({
      feature: isMr ? "merge_requests" : "issues",
      summary: `${label}: ${text(attr.title)}`, title: `${label} — ${text(attr.title)}`, url: safeUrl(attr.url),
      details: [isMr ? `${text(attr.source_branch)} → ${text(attr.target_branch)}` : action === "open" ? excerpt(attr.description) : undefined],
    });
  }
  if (kind === "push" || kind === "tag_push") {
    const ref = text(payload.ref).replace(/^refs\/(heads|tags)\//u, ""), count = Number(payload.total_commits_count) || 0;
    const who = text(payload.user_username);
    return emit({
      feature: "pushes", summary: `${who || "Someone"} pushed ${count} commit(s) to ${ref}`,
      title: `${who} pushed ${count} commit(s) to ${ref}`, url: safeUrl(project.web_url), details: commits(payload),
    });
  }
  if (kind === "pipeline") {
    const status = text(attr.status), pipelineId = text(attr.id);
    if (!["success", "failed", "canceled"].includes(status)) return { ok: true, events: [] };
    return emit({
      feature: "pipelines", ...(pipelineId ? { factKey: `pipeline:${path || "*"}:${pipelineId}` } : {}),
      summary: `Pipeline ${status} on ${text(attr.ref)}`, title: `Pipeline #${pipelineId} ${status} on ${text(attr.ref)}`,
      url: safeUrl(attr.url) ?? safeUrl(`${text(project.web_url)}/-/pipelines/${pipelineId}`),
    });
  }
  if (kind === "note") {
    const summary = `${text(record(payload.user).username)} commented on ${text(attr.noteable_type)}`;
    return emit({ feature: "comments", summary, title: summary, url: safeUrl(attr.url), details: [excerpt(attr.note)] });
  }
  if (kind === "release") {
    const action = text(payload.action), key = text(payload.id) || text(payload.tag) || text(payload.name);
    const rank = action === "create" ? 10 : action === "update" ? 20 : action === "delete" ? 30 : undefined;
    const name = text(payload.name) || text(payload.tag);
    return emit({
      feature: "releases",
      ...(key ? { factKey: `release:${path || "*"}:${key.toLowerCase()}`, ...(rank !== undefined ? { factRank: rank } : {}) } : {}),
      summary: `Release ${action}: ${name}`, title: `Release ${action} — ${name}`, url: safeUrl(payload.url),
    });
  }
  return { ok: true, events: [] };
});
