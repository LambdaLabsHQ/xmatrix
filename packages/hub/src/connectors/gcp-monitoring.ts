import type { ConnectorAction } from "./provider";
import { isPublicHttpsUrl, ProviderRequestError } from "./http";
import { record, text } from "./event-format";
import {
  appendNextPageToken, columns, gcpAction, hasControlChars, isIntInRange, listRecords, pagedUrl,
  parseDisplayName, parsePagedProject, parseProjectJson, parseScopedId, parseScopedJson, report, request,
} from "./gcp-common";

const MONITORING_BASE = "https://monitoring.googleapis.com/v3/projects";
const RESOURCE_ID = /^[A-Za-z0-9_-]{1,128}$/u;
const PERIODS = new Set(["60s", "300s", "600s", "900s"]);
const REGIONS = new Set(["USA", "USA_OREGON", "USA_IOWA", "USA_VIRGINIA", "EUROPE", "SOUTH_AMERICA", "ASIA_PACIFIC"]);
const COMBINERS = new Set(["AND", "OR", "AND_WITH_MATCHING_RESOURCE"]);
const COMPARISONS = new Set(["COMPARISON_GT", "COMPARISON_GE", "COMPARISON_LT", "COMPARISON_LE", "COMPARISON_EQ", "COMPARISON_NE"]);
const ALIGNERS = new Set([
  "ALIGN_NONE", "ALIGN_DELTA", "ALIGN_RATE", "ALIGN_MEAN", "ALIGN_MIN", "ALIGN_MAX",
  "ALIGN_SUM", "ALIGN_COUNT", "ALIGN_COUNT_TRUE", "ALIGN_COUNT_FALSE", "ALIGN_FRACTION_TRUE",
]);
const REDUCERS = new Set([
  "REDUCE_NONE", "REDUCE_MEAN", "REDUCE_MIN", "REDUCE_MAX", "REDUCE_SUM", "REDUCE_COUNT", "REDUCE_COUNT_TRUE", "REDUCE_COUNT_FALSE",
]);
const HOST = /^(?:(?:[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?\.)+[a-z]{2,63}|(?:\d{1,3}\.){3}\d{1,3})$/u;
const EMAIL = /^[^\s@<>(),;:"\\[\]]+@[^\s@<>(),;:"\\[\]]+\.[^\s@<>(),;:"\\[\]]+$/u;
const NOTIFICATION_CHANNEL_NAME = /^projects\/(?:[a-z][a-z0-9-]{4,28}[a-z0-9]|[1-9][0-9]{5,19})\/notificationChannels\/[A-Za-z0-9_-]{1,128}$/u;
const DURATION = /^[1-9][0-9]{0,5}s$/u;
const ALERT_POLICY_KEYS = [
  "displayName", "combiner", "enabled", "notificationChannels", "uptimeCheckId",
  "duration", "thresholdValue", "comparison", "conditions", "documentation", "autoClose",
] as const;
const CONDITION_KEYS = ["displayName", "filter", "comparison", "thresholdValue", "duration", "alignmentPeriod", "perSeriesAligner", "crossSeriesReducer"];
const UPTIME_UPDATE_KEYS = ["displayName", "port", "path", "period", "timeout", "selectedRegions", "acceptedResponseStatusCodes"];

const monitoringUrl = (projectId: string, path: string) => `https://console.cloud.google.com/monitoring/${path}?project=${projectId}`;
const inSet = (set: Set<string>, v: unknown): v is string => typeof v === "string" && set.has(v);

function isPublicIpv4(host: string): boolean {
  const parts = host.split(".");
  if (parts.length !== 4 || !parts.every(p => /^\d{1,3}$/u.test(p))) return false;
  const [a, b, c, d] = parts.map(Number) as [number, number, number, number];
  if ([a, b, c, d].some(n => n < 0 || n > 255)) return false;
  if (a === 0 || a === 10 || a === 127 || a >= 224) return false;
  if ((a === 100 && b >= 64 && b <= 127) || (a === 169 && b === 254) || (a === 192 && b === 168)) return false;
  return !(a === 172 && b >= 16 && b <= 31);
}

function isValidUptimeHost(host: string): boolean {
  const lower = host.trim().toLowerCase();
  if (!lower || lower.length > 253 || !HOST.test(lower)) return false;
  if (/^\d+\.\d+\.\d+\.\d+$/u.test(lower)) return isPublicIpv4(lower);
  return lower !== "localhost" && !lower.endsWith(".localhost") && !lower.endsWith(".internal");
}

function redactUrl(raw: unknown): string {
  const value = text(raw);
  if (!value) return "-";
  try {
    const parsed = new URL(value);
    const path = parsed.pathname.startsWith("/api/connectors/gcp/events/") ? "/api/connectors/gcp/events/[redacted]" : parsed.pathname;
    return `${parsed.origin}${path}${parsed.search ? "?[redacted]" : ""}`;
  } catch { return "(invalid-url)"; }
}

const isDuration = (raw: unknown): raw is string => typeof raw === "string" && DURATION.test(raw);
const isValidTimeout = (raw: unknown): raw is string => isDuration(raw) && isIntInRange(Number(raw.slice(0, -1)), 1, 60);
const isValidPath = (raw: unknown): raw is string =>
  typeof raw === "string" && raw.startsWith("/") && raw.length <= 500 && !hasControlChars(raw);

function validateUptimePatchFields(raw: Record<string, unknown>): Record<string, unknown> | string {
  const out: Record<string, unknown> = {};
  if (raw.displayName !== undefined) {
    const name = parseDisplayName(raw.displayName);
    if (!name) return "displayName must be 1-200 characters without control characters";
    out.displayName = name;
  }
  const simpleChecks: ReadonlyArray<readonly [string, (v: unknown) => boolean, string]> = [
    ["port", v => isIntInRange(v, 1, 65535), "port must be a whole number from 1 to 65535"],
    ["path", isValidPath, "path must start with / and be at most 500 characters"],
    ["period", v => inSet(PERIODS, v), `period must be one of ${[...PERIODS].join(", ")}`],
    ["timeout", isValidTimeout, "timeout must be seconds from 1s to 60s"],
  ];
  for (const [k, ok, err] of simpleChecks) {
    if (raw[k] !== undefined) {
      if (!ok(raw[k])) return err;
      out[k] = raw[k];
    }
  }
  if (raw.selectedRegions !== undefined) {
    if (!Array.isArray(raw.selectedRegions) || !raw.selectedRegions.length || raw.selectedRegions.length > 7) {
      return "selectedRegions must list 1-7 GCP uptime regions";
    }
    if (raw.selectedRegions.some(r => !inSet(REGIONS, r))) return `selectedRegions entries must be one of ${[...REGIONS].join(", ")}`;
    out.selectedRegions = [...new Set(raw.selectedRegions as string[])];
  }
  if (raw.acceptedResponseStatusCodes !== undefined) {
    if (!Array.isArray(raw.acceptedResponseStatusCodes) || !raw.acceptedResponseStatusCodes.length || raw.acceptedResponseStatusCodes.length > 10) {
      return "acceptedResponseStatusCodes must list 1-10 HTTP status codes";
    }
    if (raw.acceptedResponseStatusCodes.some(c => !isIntInRange(c, 100, 599))) return "each status code must be a whole number from 100 to 599";
    out.acceptedResponseStatusCodes = (raw.acceptedResponseStatusCodes as number[]).map(statusValue => ({ statusValue }));
  }
  return out;
}

function validateConditions(raw: unknown): Record<string, unknown>[] | string {
  if (!Array.isArray(raw) || !raw.length || raw.length > 5) return "conditions must list 1-5 alert conditions";
  const conditions: Record<string, unknown>[] = [];
  for (const entry of raw) {
    if (!entry || typeof entry !== "object" || Array.isArray(entry)) return "each condition must be an object";
    const row = entry as Record<string, unknown>;
    if (Object.keys(row).some(k => !CONDITION_KEYS.includes(k))) return `condition options are ${CONDITION_KEYS.join(", ")}`;
    const displayName = parseDisplayName(row.displayName);
    if (!displayName) return "condition.displayName must be 1-200 characters";
    if (typeof row.filter !== "string" || !row.filter.trim() || row.filter.length > 1_000 || hasControlChars(row.filter)) {
      return "condition.filter must be a non-empty Monitoring filter up to 1000 characters";
    }
    if (!inSet(COMPARISONS, row.comparison)) return `condition.comparison must be one of ${[...COMPARISONS].join(", ")}`;
    if (typeof row.thresholdValue !== "number" || !Number.isFinite(row.thresholdValue)) return "condition.thresholdValue must be a finite number";
    if (!isDuration(row.duration)) return "condition.duration must be seconds like 60s or 300s";
    const agg: Record<string, unknown> = {};
    const aggChecks: ReadonlyArray<readonly [string, (v: unknown) => boolean, string]> = [
      ["alignmentPeriod", isDuration, "condition.alignmentPeriod must be seconds like 60s"],
      ["perSeriesAligner", v => inSet(ALIGNERS, v), `condition.perSeriesAligner must be one of ${[...ALIGNERS].join(", ")}`],
      ["crossSeriesReducer", v => inSet(REDUCERS, v), `condition.crossSeriesReducer must be one of ${[...REDUCERS].join(", ")}`],
    ];
    for (const [k, ok, err] of aggChecks) {
      if (row[k] !== undefined) {
        if (!ok(row[k])) return err;
        agg[k] = row[k];
      }
    }
    conditions.push({
      displayName,
      conditionThreshold: {
        filter: row.filter.trim(), comparison: row.comparison, thresholdValue: row.thresholdValue, duration: row.duration,
        ...(Object.keys(agg).length ? { aggregations: [agg] } : {}),
      },
    });
  }
  return conditions;
}

function parseAlertPolicyPayload(raw: Record<string, unknown>, isUpdate: boolean): { body: Record<string, unknown>; mask: string[] } | string {
  const body: Record<string, unknown> = {}, mask: string[] = [];
  const put = (key: string, maskKey: string, val: unknown) => {
    body[key] = val;
    mask.push(maskKey);
  };
  if (raw.displayName !== undefined) {
    const name = parseDisplayName(raw.displayName);
    if (!name) return "displayName must be 1-200 characters without control characters";
    put("displayName", "display_name", name);
  } else if (!isUpdate) return "displayName is required";
  if (raw.combiner !== undefined) {
    if (!inSet(COMBINERS, raw.combiner)) return `combiner must be one of ${[...COMBINERS].join(", ")}`;
    put("combiner", "combiner", raw.combiner);
  } else if (!isUpdate) body.combiner = "OR";
  if (raw.enabled !== undefined) {
    if (typeof raw.enabled !== "boolean") return "enabled must be a boolean";
    put("enabled", "enabled", raw.enabled);
  } else if (!isUpdate) body.enabled = true;
  if (raw.notificationChannels !== undefined) {
    if (!Array.isArray(raw.notificationChannels) || raw.notificationChannels.length > 20) {
      return "notificationChannels must list at most 20 channel resource names";
    }
    if (raw.notificationChannels.some(c => typeof c !== "string" || !NOTIFICATION_CHANNEL_NAME.test(c))) {
      return "each notificationChannel must match projects/<project>/notificationChannels/<id>";
    }
    put("notificationChannels", "notification_channels", [...new Set(raw.notificationChannels as string[])]);
  }
  if (raw.documentation !== undefined) {
    if (typeof raw.documentation !== "string" || raw.documentation.length > 2_000) return "documentation must be a string up to 2000 characters";
    put("documentation", "documentation", { content: raw.documentation, mimeType: "text/markdown" });
  }
  if (raw.autoClose !== undefined) {
    if (!isDuration(raw.autoClose) || Number(raw.autoClose.slice(0, -1)) < 1_800) {
      return "autoClose must be a duration in seconds of at least 1800s";
    }
    put("alertStrategy", "alert_strategy", { autoClose: raw.autoClose });
  }
  if (raw.uptimeCheckId !== undefined && raw.conditions !== undefined) return "specify either uptimeCheckId or conditions, not both";
  if (raw.uptimeCheckId !== undefined) {
    if (typeof raw.uptimeCheckId !== "string" || !RESOURCE_ID.test(raw.uptimeCheckId)) return "uptimeCheckId must be a valid uptime check ID";
    const duration = raw.duration ?? "120s", thresholdValue = raw.thresholdValue ?? 1, comparison = raw.comparison ?? "COMPARISON_GT";
    if (!isDuration(duration)) return "duration must be seconds like 60s or 120s";
    if (typeof thresholdValue !== "number" || !Number.isFinite(thresholdValue)) return "thresholdValue must be a finite number";
    if (!inSet(COMPARISONS, comparison)) return `comparison must be one of ${[...COMPARISONS].join(", ")}`;
    put("conditions", "conditions", [{
      displayName: `Uptime check ${raw.uptimeCheckId} failed`,
      conditionThreshold: {
        filter: `metric.type="monitoring.googleapis.com/uptime_check/check_passed" AND resource.type="uptime_url" `
          + `AND metric.label."check_id"=${JSON.stringify(raw.uptimeCheckId)}`,
        comparison, thresholdValue, duration,
        aggregations: [{
          alignmentPeriod: "60s", perSeriesAligner: "ALIGN_NEXT_OLDER",
          crossSeriesReducer: "REDUCE_COUNT_FALSE", groupByFields: ["resource.label.*"],
        }],
      },
    }]);
  } else if (raw.conditions !== undefined) {
    const conditions = validateConditions(raw.conditions);
    if (typeof conditions === "string") return conditions;
    put("conditions", "conditions", conditions);
  } else if (!isUpdate) return "specify uptimeCheckId or conditions";
  return isUpdate && !mask.length ? "provide at least one alert policy field to update" : { body, mask };
}

const monitoringPatch = async (
  credentials: Readonly<Record<string, string>>, resourcePath: string, body: Record<string, unknown>,
  mask: string, title: string, fallbackName: string, consoleUrl: string,
) => {
  const url = new URL(resourcePath);
  url.searchParams.set("updateMask", mask);
  const result = await request(credentials, url, body, undefined, "PATCH");
  return report(title, [
    columns("Name", result.name ?? fallbackName), columns("Display name", result.displayName), columns("Updated fields", mask),
  ], {}, consoleUrl);
};

const monitoringListAction = (
  resource: string, titleSuffix: string, consolePath: string, formatRow: (row: Record<string, unknown>) => string,
): ConnectorAction =>
  gcpAction("read", parsePagedProject, async ({ credentials }, input) => {
    const result = await request(credentials, pagedUrl(`${MONITORING_BASE}/${input.project}/${resource}`, "pageSize", input.pageToken));
    const rows = listRecords(result, resource).map(formatRow);
    appendNextPageToken(rows, result);
    return report(`${input.project} ${titleSuffix}`, rows, result, monitoringUrl(input.project!, consolePath));
  });

const monitoringDeleteAction = (resource: string, label: string, title: string, rowLabel: string, consolePath: string): ConnectorAction =>
  gcpAction("write", s => parseScopedId(s, RESOURCE_ID, label, true), async ({ credentials, authorizeWrite }, input) => {
    await authorizeWrite?.();
    await request(credentials, `${MONITORING_BASE}/${input.project}/${resource}/${encodeURIComponent(input.id!)}`, undefined, undefined, "DELETE");
    return report(title, [columns(rowLabel, `projects/${input.project}/${resource}/${input.id}`)], {}, monitoringUrl(input.project!, consolePath));
  });

const monitoringCreatePost = async (
  credentials: Readonly<Record<string, string>>, authorizeWrite: (() => Promise<void>) | undefined,
  project: string, resource: string, body: unknown, title: string, consolePath: string,
  extraRows: (result: Record<string, unknown>) => string[],
) => {
  await authorizeWrite?.();
  const result = await request(credentials, `${MONITORING_BASE}/${project}/${resource}`, body);
  return report(title, [columns("Name", result.name), ...extraRows(result)], {}, monitoringUrl(project, consolePath));
};

export const GCP_MONITORING_ACTIONS: Record<string, ConnectorAction> = {
  list_uptime_checks: monitoringListAction("uptimeCheckConfigs", "uptime checks (name, displayName, host, probe, period, timeout)", "uptime", row => {
    const host = text(record(record(row.monitoredResource).labels).host) || "-";
    const http = record(row.httpCheck);
    const probe = row.tcpCheck ? `tcp:${text(record(row.tcpCheck).port)}`
      : row.httpCheck ? `${http.useSsl === true ? "https" : "http"}:${text(http.port)}${text(http.path) || "/"}` : "-";
    return columns(row.name, row.displayName, host, probe, row.period, row.timeout);
  }),
  create_uptime_check: gcpAction("write", statement => {
    const ctx = parseProjectJson(statement, ["host", "protocol", ...UPTIME_UPDATE_KEYS]);
    if (typeof ctx === "string") return ctx;
    const { raw } = ctx, displayName = parseDisplayName(raw.displayName);
    if (!displayName) return "displayName must be 1-200 characters without control characters";
    if (typeof raw.host !== "string" || !isValidUptimeHost(raw.host)) return "host must be a public hostname or public IPv4 address";
    const protocol = typeof raw.protocol === "string" ? raw.protocol.toLowerCase() : "https";
    if (!["https", "http", "tcp"].includes(protocol)) return "protocol must be https, http or tcp";
    const fields = validateUptimePatchFields({
      port: raw.port ?? (protocol === "http" ? 80 : 443), period: raw.period ?? "60s", timeout: raw.timeout ?? "10s",
      ...(protocol !== "tcp" ? { path: raw.path ?? "/" } : {}),
      ...(raw.selectedRegions !== undefined ? { selectedRegions: raw.selectedRegions } : {}),
      ...(protocol !== "tcp" && raw.acceptedResponseStatusCodes !== undefined ? { acceptedResponseStatusCodes: raw.acceptedResponseStatusCodes } : {}),
    });
    if (typeof fields === "string") return fields;
    return {
      project: ctx.project,
      body: JSON.stringify({
        displayName, period: fields.period, timeout: fields.timeout,
        monitoredResource: { type: "uptime_url", labels: { project_id: ctx.project, host: raw.host.trim().toLowerCase() } },
        ...(fields.selectedRegions ? { selectedRegions: fields.selectedRegions } : {}),
        ...(protocol === "tcp" ? { tcpCheck: { port: fields.port } } : {
          httpCheck: {
            requestMethod: "GET", path: fields.path, port: fields.port, useSsl: protocol === "https", validateSsl: protocol === "https",
            ...(fields.acceptedResponseStatusCodes ? { acceptedResponseStatusCodes: fields.acceptedResponseStatusCodes } : {}),
          },
        }),
      }),
    };
  }, ({ credentials, authorizeWrite }, input) =>
    monitoringCreatePost(credentials, authorizeWrite, input.project!, "uptimeCheckConfigs", JSON.parse(input.body!),
      "Created Cloud Monitoring uptime check", "uptime",
      r => [columns("Display name", r.displayName), columns("Period / Timeout", `${text(r.period)} / ${text(r.timeout)}`)])),
  update_uptime_check: gcpAction("write", statement => {
    const ctx = parseScopedJson(statement, RESOURCE_ID, "uptime-check-id", UPTIME_UPDATE_KEYS);
    if (typeof ctx === "string") return ctx;
    const patch = validateUptimePatchFields(ctx.raw);
    if (typeof patch === "string") return patch;
    return !Object.keys(patch).length ? "provide at least one field to update" : { project: ctx.project, id: ctx.id, patch: JSON.stringify(patch) };
  }, async ({ credentials, authorizeWrite }, input) => {
    const resourcePath = `${MONITORING_BASE}/${input.project}/uptimeCheckConfigs/${encodeURIComponent(input.id!)}`;
    const current = await request(credentials, resourcePath), patch = JSON.parse(input.patch!) as Record<string, unknown>;
    const body: Record<string, unknown> = {}, mask: string[] = [];
    for (const [k, m] of [["displayName", "display_name"], ["period", "period"], ["timeout", "timeout"], ["selectedRegions", "selected_regions"]] as const) {
      if (patch[k] !== undefined) {
        body[k] = patch[k];
        mask.push(m);
      }
    }
    if (patch.port !== undefined || patch.path !== undefined || patch.acceptedResponseStatusCodes !== undefined) {
      if (current.tcpCheck) {
        if (patch.path !== undefined || patch.acceptedResponseStatusCodes !== undefined) {
          throw new ProviderRequestError(400, "path and acceptedResponseStatusCodes apply only to HTTP/HTTPS uptime checks");
        }
        body.tcpCheck = { ...record(current.tcpCheck), ...(patch.port !== undefined ? { port: patch.port } : {}) };
        mask.push("tcp_check");
      } else if (current.httpCheck) {
        body.httpCheck = {
          ...record(current.httpCheck), ...(patch.port !== undefined ? { port: patch.port } : {}),
          ...(patch.path !== undefined ? { path: patch.path } : {}),
          ...(patch.acceptedResponseStatusCodes !== undefined ? { acceptedResponseStatusCodes: patch.acceptedResponseStatusCodes } : {}),
        };
        mask.push("http_check");
      } else throw new ProviderRequestError(409, "Uptime check has neither httpCheck nor tcpCheck");
    }
    await authorizeWrite?.();
    return monitoringPatch(
      credentials, resourcePath, body, mask.join(","), "Updated Cloud Monitoring uptime check",
      `projects/${input.project}/uptimeCheckConfigs/${input.id}`, monitoringUrl(input.project!, "uptime"),
    );
  }),
  delete_uptime_check: monitoringDeleteAction("uptimeCheckConfigs", "uptime-check-id", "Deleted Cloud Monitoring uptime check", "Uptime check", "uptime"),
  list_notification_channels: monitoringListAction(
    "notificationChannels", "notification channels (name, type, displayName, enabled, destination)", "alerting/notifications",
    row => {
      const labels = record(row.labels);
      return columns(
        row.name, row.type, row.displayName, row.enabled === false ? "disabled" : "enabled",
        labels.url ? redactUrl(labels.url) : text(labels.email_address) || "-",
      );
    },
  ),
  create_notification_channel: gcpAction("write", (statement): Record<string, string> | string => {
    const ctx = parseProjectJson(statement, ["type", "displayName", "target", "url", "emailAddress", "enabled"]);
    if (typeof ctx === "string") return ctx;
    const { raw } = ctx, displayName = parseDisplayName(raw.displayName);
    if (raw.type !== "webhook_tokenauth" && raw.type !== "email") return "type must be webhook_tokenauth or email";
    if (!displayName) return "displayName must be 1-200 characters without control characters";
    if (raw.enabled !== undefined && typeof raw.enabled !== "boolean") return "enabled must be a boolean";
    const base = { type: raw.type, displayName, enabled: raw.enabled ?? true };
    if (raw.type === "webhook_tokenauth") {
      if (raw.emailAddress !== undefined) return "emailAddress applies only to email channels";
      const useSpaceIngress = raw.target === "xmatrix";
      if (raw.target !== undefined && !useSpaceIngress) return 'target must be "xmatrix"';
      if (useSpaceIngress && raw.url !== undefined) return 'specify either target:"xmatrix" or url, not both';
      if (useSpaceIngress) return { project: ctx.project, target: "xmatrix", body: JSON.stringify({ ...base, labels: {} }) };
      if (typeof raw.url !== "string" || raw.url.length > 2_000) {
        return 'webhook_tokenauth requires target:"xmatrix" or a credential-free public https url';
      }
      let parsed: URL;
      try { parsed = new URL(raw.url); } catch { return "url must be a valid public https URL"; }
      if (!isPublicHttpsUrl(parsed) || parsed.username || parsed.password || parsed.search || parsed.hash) {
        return 'url must be a public https URL without query parameters or embedded credentials; use target:"xmatrix" for this Space';
      }
      return { project: ctx.project, body: JSON.stringify({ ...base, labels: { url: parsed.toString() } }) };
    }
    if (raw.target !== undefined || raw.url !== undefined) return "target and url apply only to webhook_tokenauth channels";
    if (typeof raw.emailAddress !== "string" || raw.emailAddress.length > 254 || !EMAIL.test(raw.emailAddress.trim())) {
      return "email channel requires a valid emailAddress";
    }
    return { project: ctx.project, body: JSON.stringify({ ...base, labels: { email_address: raw.emailAddress.trim() } }) };
  }, async ({ credentials, authorizeWrite, gcpWebhookIngressUrl }, input) => {
    const body = JSON.parse(input.body!) as Record<string, unknown>, isSpaceIngress = input.target === "xmatrix";
    if (isSpaceIngress) {
      if (!gcpWebhookIngressUrl) throw new ProviderRequestError(503, "Google Cloud Monitoring ingress is not available in this context");
      body.labels = { url: gcpWebhookIngressUrl() };
    }
    const labels = record(body.labels);
    const destination = isSpaceIngress ? "xMatrix Space ingress (authenticated)" : labels.url ? redactUrl(labels.url) : text(labels.email_address);
    return monitoringCreatePost(credentials, authorizeWrite, input.project!, "notificationChannels", body,
      "Created Cloud Monitoring notification channel", "alerting/notifications",
      r => [columns("Type", r.type ?? body.type), columns("Display name", r.displayName ?? body.displayName), columns("Destination", destination)]);
  }),
  delete_notification_channel: gcpAction("write", statement => {
    const ctx = parseScopedJson(statement, RESOURCE_ID, "channel-id", ["force"], true);
    if (typeof ctx === "string") return ctx;
    if (ctx.raw.force !== undefined && typeof ctx.raw.force !== "boolean") return "force must be a boolean";
    return { project: ctx.project, id: ctx.id, ...(ctx.raw.force === true ? { force: "1" } : {}) };
  }, async ({ credentials, authorizeWrite }, input) => {
    await authorizeWrite?.();
    const url = new URL(`${MONITORING_BASE}/${input.project}/notificationChannels/${encodeURIComponent(input.id!)}`);
    if (input.force === "1") url.searchParams.set("force", "true");
    await request(credentials, url, undefined, undefined, "DELETE");
    return report(
      "Deleted Cloud Monitoring notification channel",
      [columns("Channel", `projects/${input.project}/notificationChannels/${input.id}`)],
      {}, monitoringUrl(input.project!, "alerting/notifications"),
    );
  }),
  create_alert_policy: gcpAction("write", statement => {
    const ctx = parseProjectJson(statement, ALERT_POLICY_KEYS);
    if (typeof ctx === "string") return ctx;
    const parsed = parseAlertPolicyPayload(ctx.raw, false);
    return typeof parsed === "string" ? parsed : { project: ctx.project, body: JSON.stringify(parsed.body) };
  }, ({ credentials, authorizeWrite }, input) =>
    monitoringCreatePost(credentials, authorizeWrite, input.project!, "alertPolicies", JSON.parse(input.body!),
      "Created Cloud Monitoring alert policy", "alerting",
      r => [columns("Display name", r.displayName), columns("Enabled", r.enabled === false ? "disabled" : "enabled")])),
  update_alert_policy: gcpAction("write", statement => {
    const ctx = parseScopedJson(statement, RESOURCE_ID, "policy-id", ALERT_POLICY_KEYS);
    if (typeof ctx === "string") return ctx;
    const parsed = parseAlertPolicyPayload(ctx.raw, true);
    return typeof parsed === "string" ? parsed : { project: ctx.project, id: ctx.id, body: JSON.stringify(parsed.body), mask: parsed.mask.join(",") };
  }, async ({ credentials, authorizeWrite }, input) => {
    await authorizeWrite?.();
    return monitoringPatch(
      credentials, `${MONITORING_BASE}/${input.project}/alertPolicies/${encodeURIComponent(input.id!)}`,
      JSON.parse(input.body!) as Record<string, unknown>, input.mask!, "Updated Cloud Monitoring alert policy",
      `projects/${input.project}/alertPolicies/${input.id}`, monitoringUrl(input.project!, "alerting"),
    );
  }),
  delete_alert_policy: monitoringDeleteAction("alertPolicies", "policy-id", "Deleted Cloud Monitoring alert policy", "Alert policy", "alerting"),
};
