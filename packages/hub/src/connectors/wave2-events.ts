import { hmacBytes, sha256Hex, timingSafeEqual } from "@xmatrix/protocol";
import { createSignedJsonReceiver, STRIPE_SIGNATURE, TELEGRAM_SECRET_TOKEN } from "./delivery-proof";
import { stripeEvent } from "./stripe-event";
import { connectorEvent, excerpt, lowerHeader, okEvents, record, safeUrl, sourceToken, text } from "./event-format";

const EMPTY = { ok: true as const, events: [] };

export const receiveBitbucketDelivery = createSignedJsonReceiver({
  name: "Bitbucket", secretField: "webhookSecret", proof: { header: "x-hub-signature", prefix: "sha256=" },
}, (delivery, payload) => {
  const key = lowerHeader(delivery.headers, "x-event-key"), repository = text(record(payload.repository).full_name);
  const base = {
    eventId: `bitbucket:${lowerHeader(delivery.headers, "x-request-uuid") || `${key}:${Date.now()}`}`,
    sourceRef: `bitbucket:${sourceToken(repository) || "*"}`, provider: `Bitbucket · ${repository || "repository"}`,
  };
  const actor = text(record(payload.actor).display_name);
  if (key.startsWith("pullrequest:")) {
    const pull = record(payload.pullrequest), verb = key.slice("pullrequest:".length).replace(/_/gu, " ");
    const feature = key.startsWith("pullrequest:comment") ? "comments" : "pull_requests";
    return okEvents(connectorEvent({
      ...base, feature, url: safeUrl(record(record(pull.links).html).href),
      summary: `PR #${text(pull.id)} ${verb}: ${text(pull.title)}`, title: `PR #${text(pull.id)} ${verb} — ${text(pull.title)}`,
      details: [actor ? `By ${actor}` : undefined, feature === "comments" ? excerpt(record(record(payload.comment).content).raw) : undefined],
    }));
  }
  if (key === "repo:push") {
    const changes = Array.isArray(record(payload.push).changes) ? record(payload.push).changes as unknown[] : [];
    const summary = `${actor} pushed to ${text(record(record(changes[0]).new).name)}`;
    return okEvents(connectorEvent({ ...base, feature: "pushes", summary, title: summary }));
  }
  if (key === "repo:commit_status_updated" || key === "repo:commit_status_created") {
    const status = record(payload.commit_status), state = text(status.state);
    if (state === "INPROGRESS") return EMPTY;
    const summary = `${text(status.name)} ${state.toLowerCase()}`;
    return okEvents(connectorEvent({
      ...base, feature: "builds", summary, url: safeUrl(status.url),
      title: `${summary}${text(status.refname) ? ` on ${text(status.refname)}` : ""}`,
    }));
  }
  return EMPTY;
});

export const receiveCircleCiDelivery = createSignedJsonReceiver(
  { name: "CircleCI", secretField: "webhookSecret", proof: { header: "circleci-signature", prefix: "v1=" } },
  (_, payload) => {
    const type = text(payload.type), project = record(payload.project), workflow = record(payload.workflow);
    const subject = type === "job-completed" ? record(payload.job) : workflow, status = text(subject.status);
    const branch = text(record(record(payload.pipeline).vcs).branch);
    return okEvents(connectorEvent({
      eventId: `circleci:${text(payload.id)}`, sourceRef: `circleci:${sourceToken(project.slug) || "*"}`,
      feature: status === "success" ? "succeeded" : "failed", summary: `${text(subject.name)} ${status} on ${branch}`,
      provider: `CircleCI · ${text(project.name) || "project"}`, url: safeUrl(workflow.url),
      title: `${type === "job-completed" ? "Job" : "Workflow"} ${text(subject.name)} ${status}${branch ? ` on ${branch}` : ""}`,
    }));
  },
);

export const receiveBuildkiteDelivery = createSignedJsonReceiver(
  { name: "Buildkite", secretField: "webhookToken", proof: { header: "x-buildkite-token", token: true } },
  (_, payload) => {
    if (text(payload.event) !== "build.finished") return EMPTY;
    const build = record(payload.build), pipeline = record(payload.pipeline), state = text(build.state);
    const summary = `Build #${text(build.number)} ${state} on ${text(build.branch)}`;
    return okEvents(connectorEvent({
      eventId: `buildkite:${text(build.id)}:${state}`, sourceRef: `buildkite:${sourceToken(pipeline.slug) || "*"}`,
      feature: state === "passed" ? "succeeded" : "failed", summary, title: summary,
      provider: `Buildkite · ${text(pipeline.name) || "pipeline"}`, url: safeUrl(build.web_url), details: [excerpt(build.message, 300)],
    }));
  },
);

export const receiveStripeDelivery = createSignedJsonReceiver(
  { name: "Stripe", secretField: "signingSecret", proof: STRIPE_SIGNATURE },
  (_, payload) => okEvents(stripeEvent(payload)),
);

export const receiveGrafanaDelivery = createSignedJsonReceiver(
  { name: "Grafana", secretField: "webhookToken", proof: { header: "authorization", token: true, bearer: true } },
  async (_, payload) => {
    const status = text(payload.status), allAlerts = Array.isArray(payload.alerts) ? payload.alerts.map(record) : [];
    const identity = JSON.stringify([text(payload.receiver), text(payload.groupKey), status,
      allAlerts.map(a => JSON.stringify([text(a.fingerprint), text(a.startsAt), text(a.status)])).sort()]);
    return okEvents(connectorEvent({
      eventId: `grafana:${await sha256Hex(identity)}`, sourceRef: `grafana:${sourceToken(payload.receiver).replace(/\s+/gu, "-") || "*"}`,
      feature: status === "resolved" ? "resolved" : "firing", summary: text(payload.title) || `Grafana ${status}`,
      provider: "Grafana", title: text(payload.title) || `Alert ${status}`, url: safeUrl(payload.externalURL),
      details: allAlerts.slice(0, 5).map(a => `- ${text(record(a.labels).alertname)}: ${text(record(a.annotations).summary)}`.slice(0, 200)),
    }));
  },
);

export const receiveOpsgenieDelivery = createSignedJsonReceiver(
  { name: "Opsgenie", secretField: "webhookToken", proof: { header: "x-xmatrix-token", token: true } },
  (_, payload) => {
    const action = text(payload.action), alert = record(payload.alert), alertId = text(alert.alertId);
    const feature = action === "Create" ? "created" : action === "Acknowledge" ? "acknowledged" : action === "Close" ? "closed" : "updated";
    const factRank = feature === "created" ? 10 : feature === "acknowledged" ? 20 : feature === "updated" ? 25 : 30;
    return okEvents(connectorEvent({
      eventId: `opsgenie:${alertId}:${action}:${text(alert.updatedAt)}`.slice(0, 150),
      ...(alertId ? { factKey: `alert:${alertId}`, factRank } : {}),
      sourceRef: `opsgenie:${sourceToken(payload.integrationName).replace(/[^a-z0-9_.-]/gu, "-") || "*"}`,
      feature, summary: `Alert ${text(alert.tinyId)} ${feature}: ${text(alert.message)}`,
      provider: "Opsgenie", title: `Alert ${text(alert.tinyId)} ${feature} — ${text(alert.message)}`,
    }));
  },
);

async function netlifySignatureValid(secret: string | undefined, token: string, rawBody: string): Promise<boolean> {
  const [header, claims, signature] = token.split(".");
  if (!secret || !header || !claims || !signature) return false;
  const expected = btoa(String.fromCharCode(...await hmacBytes("SHA-256", secret, `${header}.${claims}`)))
    .replace(/\+/gu, "-").replace(/\//gu, "_").replace(/=+$/u, "");
  if (!timingSafeEqual(signature, expected)) return false;
  try {
    const decoded = JSON.parse(atob(claims.replace(/-/gu, "+").replace(/_/gu, "/"))) as Record<string, unknown>;
    return decoded.iss === "netlify" && decoded.sha256 === await sha256Hex(rawBody);
  } catch { return false; }
}

export const receiveNetlifyDelivery = createSignedJsonReceiver({
  name: "Netlify", secretField: "webhookSecret",
  proof: (delivery, secret) => netlifySignatureValid(secret, lowerHeader(delivery.headers, "x-webhook-signature"), delivery.rawBody),
}, (_, payload) => {
  const state = text(payload.state), deployId = text(payload.id);
  const factRank = state === "ready" || state === "error" ? 30 : state === "building" ? 20 : 10;
  return okEvents(connectorEvent({
    eventId: `netlify:${deployId}:${state}`, ...(deployId ? { factKey: `deploy:${deployId}`, factRank } : {}),
    sourceRef: `netlify:${sourceToken(payload.name) || "*"}`,
    feature: state === "ready" ? "succeeded" : state === "error" ? "failed" : "created",
    summary: `${text(payload.name)} deploy ${state}`, provider: `Netlify · ${text(payload.name) || "site"}`,
    title: `Deploy ${state}${text(payload.branch) ? ` on ${text(payload.branch)}` : ""}`,
    url: safeUrl(payload.deploy_ssl_url) ?? safeUrl(payload.admin_url), details: [excerpt(payload.error_message, 400)],
  }));
});

export const receiveTelegramDelivery = createSignedJsonReceiver(
  { name: "Telegram", secretField: "webhookSecret", proof: TELEGRAM_SECRET_TOKEN },
  (_, payload) => {
    const message = record(payload.message), chat = record(message.chat), from = record(message.from);
    if (!text(message.text) || from.is_bot === true) return EMPTY;
    const where = text(chat.title) || text(chat.id);
    return okEvents(connectorEvent({
      eventId: `telegram:${text(payload.update_id)}`, sourceRef: `telegram:${text(chat.id) || "*"}`, feature: "messages",
      summary: `Telegram message in ${where}`, provider: "Telegram",
      title: `${text(from.username) || text(from.first_name) || "Someone"} in ${where}`, details: [excerpt(message.text, 1_500)],
    }));
  },
);
