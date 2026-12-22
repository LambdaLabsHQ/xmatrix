import {
  gcp_mon_format_list_row,
  gcp_mon_merge_update_uptime_check,
  gcp_mon_parse_alert_policy,
  gcp_mon_parse_create_notification_channel,
  gcp_mon_parse_create_uptime_check,
  gcp_mon_parse_update_uptime_check,
  gcp_mon_redact_url,
} from "#mbt/connectors_core";
import { shieldJson, unshieldValue } from "../mbt-json";
import { record, text } from "./event-format";
import {
  appendNextPageToken,
  columns,
  list,
  PAGE_SIZE,
  parsePagedProject,
  parseProjectJson,
  parseScopedId,
  parseScopedJson,
  report,
  request,
} from "./gcp-common";
import { isPublicHttpsUrl, ProviderRequestError } from "./http";
import type { ConnectorAction } from "./provider";

const MONITORING_BASE = "https://monitoring.googleapis.com/v3/projects";
const RESOURCE_ID = /^[A-Za-z0-9_-]{1,128}$/u;
const ALERT_POLICY_KEYS = ["displayName", "combiner", "enabled", "notificationChannels", "uptimeCheckId",
  "duration", "thresholdValue", "comparison", "conditions", "documentation", "autoClose"] as const;

function monitoringDeleteAction(resource: string, label: string, title: string, rowLabel: string, consolePath: string): ConnectorAction {
  return {
    effect: "write", requires: ["oauthToken"],
    parse: (statement) => parseScopedId(statement, RESOURCE_ID, label, true),
    async execute({ credentials, authorizeWrite }, input) {
      await authorizeWrite?.();
      await request(credentials, `${MONITORING_BASE}/${input.project}/${resource}/${encodeURIComponent(input.id!)}`, undefined, undefined, "DELETE");
      return report(title, [columns(rowLabel, `projects/${input.project}/${resource}/${input.id}`)], {},
        `https://console.cloud.google.com/monitoring/${consolePath}?project=${input.project}`);
    },
  };
}

function monitoringListAction(resource: string, titleSuffix: string, consolePath: string): ConnectorAction {
  return {
    effect: "read", requires: ["oauthToken"],
    parse: parsePagedProject,
    async execute({ credentials }, input) {
      const url = new URL(`${MONITORING_BASE}/${input.project!}/${resource}`);
      url.searchParams.set("pageSize", String(PAGE_SIZE));
      if (input.pageToken) url.searchParams.set("pageToken", input.pageToken);
      const result = await request(credentials, url);
      const rows = list(result, resource).map((value) => {
        const { json, shielded } = shieldJson(record(value));
        return unshieldValue(gcp_mon_format_list_row(resource, json), shielded);
      });
      appendNextPageToken(rows, result);
      return report(`${input.project} ${titleSuffix}`, rows, result,
        `https://console.cloud.google.com/monitoring/${consolePath}?project=${input.project}`);
    },
  };
}

function parseShieldedPlan<T extends { raw: Record<string, unknown> }>(
  ctx: T | string,
  run: (parsed: T, json: string) => { ok: boolean; error: string; payload_json: string },
): Record<string, string> | string {
  if (typeof ctx === "string") return ctx;
  const { json, shielded } = shieldJson(ctx.raw);
  const res = run(ctx, json);
  return res.ok ? unshieldValue(JSON.parse(res.payload_json) as Record<string, string>, shielded) : res.error;
}

export const GCP_MONITORING_ACTIONS: Record<string, ConnectorAction> = {
  list_uptime_checks: monitoringListAction("uptimeCheckConfigs", "uptime checks (name, displayName, host, probe, period, timeout)", "uptime"),
  create_uptime_check: {
    effect: "write", requires: ["oauthToken"],
    parse: statement => parseShieldedPlan(
      parseProjectJson(statement, ["displayName", "host", "protocol", "port", "path", "period", "timeout", "selectedRegions", "acceptedResponseStatusCodes"]),
      (ctx, json) => gcp_mon_parse_create_uptime_check(ctx.project, json),
    ),
    async execute({ credentials, authorizeWrite }, input) {
      await authorizeWrite?.();
      const result = await request(credentials, `${MONITORING_BASE}/${input.project}/uptimeCheckConfigs`, JSON.parse(input.body!));
      return report("Created Cloud Monitoring uptime check", [
        columns("Name", result.name), columns("Display name", result.displayName),
        columns("Period / Timeout", `${text(result.period)} / ${text(result.timeout)}`),
      ], {}, `https://console.cloud.google.com/monitoring/uptime?project=${input.project}`);
    },
  },
  update_uptime_check: {
    effect: "write", requires: ["oauthToken"],
    parse: statement => parseShieldedPlan(
      parseScopedJson(statement, RESOURCE_ID, "uptime-check-id", ["displayName", "port", "path", "period", "timeout", "selectedRegions", "acceptedResponseStatusCodes"]),
      (ctx, json) => gcp_mon_parse_update_uptime_check(ctx.project, ctx.id, json),
    ),
    async execute({ credentials, authorizeWrite }, input) {
      const resourcePath = `${MONITORING_BASE}/${input.project}/uptimeCheckConfigs/${encodeURIComponent(input.id!)}`;
      const current = await request(credentials, resourcePath);
      const c = shieldJson(current), p = shieldJson(JSON.parse(input.patch!));
      const merged = gcp_mon_merge_update_uptime_check(c.json, p.json);
      if (!merged.ok) throw new ProviderRequestError(merged.status, merged.error);
      const { body, mask, maskDisplay } = unshieldValue(JSON.parse(merged.payload_json) as { body: Record<string, unknown>; mask: string; maskDisplay: string }, c.shielded || p.shielded);
      await authorizeWrite?.();
      const url = new URL(resourcePath);
      url.searchParams.set("updateMask", mask);
      const result = await request(credentials, url, body, undefined, "PATCH");
      return report("Updated Cloud Monitoring uptime check", [
        columns("Name", result.name ?? `projects/${input.project}/uptimeCheckConfigs/${input.id}`),
        columns("Display name", result.displayName), columns("Updated fields", maskDisplay),
      ], {}, `https://console.cloud.google.com/monitoring/uptime?project=${input.project}`);
    },
  },
  delete_uptime_check: monitoringDeleteAction("uptimeCheckConfigs", "uptime-check-id", "Deleted Cloud Monitoring uptime check", "Uptime check", "uptime"),
  list_notification_channels: monitoringListAction("notificationChannels", "notification channels (name, type, displayName, enabled, destination)", "alerting/notifications"),
  create_notification_channel: {
    effect: "write", requires: ["oauthToken"],
    parse(statement): Record<string, string> | string {
      const ctx = parseProjectJson(statement, ["type", "displayName", "target", "url", "emailAddress", "enabled"]);
      if (typeof ctx === "string") return ctx;
      const { json, shielded } = shieldJson(ctx.raw);
      const res = gcp_mon_parse_create_notification_channel(ctx.project, json);
      if (!res.ok) return res.error;
      const parsed = unshieldValue(JSON.parse(res.payload_json) as Record<string, unknown>, shielded);
      if (typeof parsed.checkPublicHttpsUrl === "string") {
        let urlObj: URL;
        try { urlObj = new URL(parsed.checkPublicHttpsUrl); } catch { return "url must be a valid public https URL"; }
        if (!isPublicHttpsUrl(urlObj) || urlObj.username || urlObj.password || urlObj.search || urlObj.hash) {
          return 'url must be a public https URL without query parameters or embedded credentials; use target:"xmatrix" for this Space';
        }
        return {
          project: ctx.project,
          body: JSON.stringify({ type: "webhook_tokenauth", displayName: parsed.displayName, enabled: parsed.enabled, labels: { url: urlObj.toString() } }),
        };
      }
      return parsed as Record<string, string>;
    },
    async execute({ credentials, authorizeWrite, gcpWebhookIngressUrl }, input) {
      const body = JSON.parse(input.body!) as Record<string, unknown>;
      const isSpaceIngress = input.target === "xmatrix";
      if (isSpaceIngress) {
        if (!gcpWebhookIngressUrl) throw new ProviderRequestError(503, "Google Cloud Monitoring ingress is not available in this context");
        body.labels = { url: gcpWebhookIngressUrl() };
      }
      await authorizeWrite?.();
      const result = await request(credentials, `${MONITORING_BASE}/${input.project}/notificationChannels`, body);
      const labels = record(body.labels);
      const destination = isSpaceIngress ? "xMatrix Space ingress (authenticated)"
        : labels.url ? gcp_mon_redact_url(text(labels.url)) : text(labels.email_address);
      return report("Created Cloud Monitoring notification channel", [
        columns("Name", result.name), columns("Type", result.type ?? body.type),
        columns("Display name", result.displayName ?? body.displayName), columns("Destination", destination),
      ], {}, `https://console.cloud.google.com/monitoring/alerting/notifications?project=${input.project}`);
    },
  },
  delete_notification_channel: {
    effect: "write", requires: ["oauthToken"],
    parse(statement) {
      const ctx = parseScopedJson(statement, RESOURCE_ID, "channel-id", ["force"], true);
      if (typeof ctx === "string") return ctx;
      if (ctx.raw.force !== undefined && typeof ctx.raw.force !== "boolean") return "force must be a boolean";
      return { project: ctx.project, id: ctx.id, ...(ctx.raw.force === true ? { force: "1" } : {}) };
    },
    async execute({ credentials, authorizeWrite }, input) {
      await authorizeWrite?.();
      const url = new URL(`${MONITORING_BASE}/${input.project}/notificationChannels/${encodeURIComponent(input.id!)}`);
      if (input.force === "1") url.searchParams.set("force", "true");
      await request(credentials, url, undefined, undefined, "DELETE");
      return report("Deleted Cloud Monitoring notification channel", [
        columns("Channel", `projects/${input.project}/notificationChannels/${input.id}`),
      ], {}, `https://console.cloud.google.com/monitoring/alerting/notifications?project=${input.project}`);
    },
  },
  create_alert_policy: {
    effect: "write", requires: ["oauthToken"],
    parse: statement => parseShieldedPlan(
      parseProjectJson(statement, ALERT_POLICY_KEYS),
      (ctx, json) => gcp_mon_parse_alert_policy(ctx.project, "", json, false),
    ),
    async execute({ credentials, authorizeWrite }, input) {
      await authorizeWrite?.();
      const result = await request(credentials, `${MONITORING_BASE}/${input.project}/alertPolicies`, JSON.parse(input.body!));
      return report("Created Cloud Monitoring alert policy", [
        columns("Name", result.name), columns("Display name", result.displayName),
        columns("Enabled", result.enabled === false ? "disabled" : "enabled"),
      ], {}, `https://console.cloud.google.com/monitoring/alerting?project=${input.project}`);
    },
  },
  update_alert_policy: {
    effect: "write", requires: ["oauthToken"],
    parse: statement => parseShieldedPlan(
      parseScopedJson(statement, RESOURCE_ID, "policy-id", ALERT_POLICY_KEYS),
      (ctx, json) => gcp_mon_parse_alert_policy(ctx.project, ctx.id, json, true),
    ),
    async execute({ credentials, authorizeWrite }, input) {
      await authorizeWrite?.();
      const url = new URL(`${MONITORING_BASE}/${input.project}/alertPolicies/${encodeURIComponent(input.id!)}`);
      url.searchParams.set("updateMask", input.mask!);
      const result = await request(credentials, url, JSON.parse(input.body!), undefined, "PATCH");
      return report("Updated Cloud Monitoring alert policy", [
        columns("Name", result.name ?? `projects/${input.project}/alertPolicies/${input.id}`),
        columns("Display name", result.displayName), columns("Updated fields", input.mask),
      ], {}, `https://console.cloud.google.com/monitoring/alerting?project=${input.project}`);
    },
  },
  delete_alert_policy: monitoringDeleteAction("alertPolicies", "policy-id", "Deleted Cloud Monitoring alert policy", "Alert policy", "alerting"),
};
