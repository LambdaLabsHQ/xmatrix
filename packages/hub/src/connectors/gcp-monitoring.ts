import type { ConnectorAction } from "./provider";
import { isPublicHttpsUrl, ProviderRequestError } from "./http";
import { record, text } from "./event-format";
import {
  appendNextPageToken,
  columns,
  hasControlChars,
  list,
  PAGE_SIZE,
  parseDisplayName,
  parsePagedProject,
  parseProjectJson,
  parseScopedId,
  parseScopedJson,
  report,
  request,
} from "./gcp-common";

/* Cloud Monitoring v3 uptime checks, notification channels (query-redacted) and alert policies. */
const MONITORING_BASE = "https://monitoring.googleapis.com/v3/projects";
const RESOURCE_ID = /^[A-Za-z0-9_-]{1,128}$/u;
const PERIODS = new Set(["60s", "300s", "600s", "900s"]);
const REGIONS = new Set(["USA", "USA_OREGON", "USA_IOWA", "USA_VIRGINIA", "EUROPE", "SOUTH_AMERICA", "ASIA_PACIFIC"]);
const COMBINERS = new Set(["AND", "OR", "AND_WITH_MATCHING_RESOURCE"]);
const COMPARISONS = new Set(["COMPARISON_GT", "COMPARISON_GE", "COMPARISON_LT", "COMPARISON_LE", "COMPARISON_EQ", "COMPARISON_NE"]);
const ALIGNERS = new Set(["ALIGN_NONE", "ALIGN_DELTA", "ALIGN_RATE", "ALIGN_MEAN", "ALIGN_MIN", "ALIGN_MAX", "ALIGN_SUM", "ALIGN_COUNT", "ALIGN_COUNT_TRUE", "ALIGN_COUNT_FALSE", "ALIGN_FRACTION_TRUE"]);
const REDUCERS = new Set(["REDUCE_NONE", "REDUCE_MEAN", "REDUCE_MIN", "REDUCE_MAX", "REDUCE_SUM", "REDUCE_COUNT", "REDUCE_COUNT_TRUE", "REDUCE_COUNT_FALSE"]);
const HOST = /^(?:(?:[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?\.)+[a-z]{2,63}|(?:\d{1,3}\.){3}\d{1,3})$/u;
const EMAIL = /^[^\s@<>(),;:"\\[\]]+@[^\s@<>(),;:"\\[\]]+\.[^\s@<>(),;:"\\[\]]+$/u;
const NOTIFICATION_CHANNEL_NAME = /^projects\/(?:[a-z][a-z0-9-]{4,28}[a-z0-9]|[1-9][0-9]{5,19})\/notificationChannels\/[A-Za-z0-9_-]{1,128}$/u;
const DURATION = /^[1-9][0-9]{0,5}s$/u;

function isPublicIpv4(host: string): boolean {
  const parts = host.split(".");
  if (parts.length !== 4 || !parts.every((part) => /^\d{1,3}$/u.test(part))) return false;
  const [a, b, c, d] = parts.map(Number);
  if ([a, b, c, d].some((n) => n! < 0 || n! > 255)) return false;
  if (a === 0 || a === 10 || a === 127 || a! >= 224) return false;
  if (a === 100 && b! >= 64 && b! <= 127) return false;
  if ((a === 169 && b === 254) || (a === 192 && b === 168)) return false;
  return !(a === 172 && b! >= 16 && b! <= 31);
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
    const path = parsed.pathname.startsWith("/api/connectors/gcp/events/")
      ? "/api/connectors/gcp/events/[redacted]"
      : parsed.pathname;
    return `${parsed.origin}${path}${parsed.search ? "?[redacted]" : ""}`;
  } catch {
    return "(invalid-url)";
  }
}

function validateTimeout(raw: unknown): string | undefined {
  if (typeof raw !== "string" || !DURATION.test(raw)) return undefined;
  const seconds = Number(raw.slice(0, -1));
  return seconds >= 1 && seconds <= 60 ? raw : undefined;
}

function validateRegions(raw: unknown): string[] | string {
  if (!Array.isArray(raw) || raw.length === 0 || raw.length > 7) return "selectedRegions must list 1-7 GCP uptime regions";
  const result: string[] = [];
  for (const item of raw) {
    if (typeof item !== "string" || !REGIONS.has(item)) return `selectedRegions entries must be one of ${[...REGIONS].join(", ")}`;
    result.push(item);
  }
  return [...new Set(result)];
}

function validateStatusCodes(raw: unknown): Array<{ statusValue: number }> | string {
  if (!Array.isArray(raw) || raw.length === 0 || raw.length > 10) return "acceptedResponseStatusCodes must list 1-10 HTTP status codes";
  const codes: Array<{ statusValue: number }> = [];
  for (const item of raw) {
    if (typeof item !== "number" || !Number.isSafeInteger(item) || item < 100 || item > 599) {
      return "each status code must be a whole number from 100 to 599";
    }
    codes.push({ statusValue: item });
  }
  return codes;
}

function validateNotificationChannels(raw: unknown): string[] | string {
  if (!Array.isArray(raw) || raw.length > 20) return "notificationChannels must list at most 20 channel resource names";
  const channels: string[] = [];
  for (const item of raw) {
    if (typeof item !== "string" || !NOTIFICATION_CHANNEL_NAME.test(item)) {
      return "each notificationChannel must match projects/<project>/notificationChannels/<id>";
    }
    channels.push(item);
  }
  return [...new Set(channels)];
}

function buildUptimeCondition(uptimeCheckId: string, duration: string, thresholdValue: number, comparison: string, displayName: string) {
  return {
    displayName,
    conditionThreshold: {
      filter: `metric.type="monitoring.googleapis.com/uptime_check/check_passed" AND resource.type="uptime_url" AND metric.label."check_id"=${JSON.stringify(uptimeCheckId)}`,
      comparison,
      thresholdValue,
      duration,
      aggregations: [{ alignmentPeriod: "60s", perSeriesAligner: "ALIGN_NEXT_OLDER", crossSeriesReducer: "REDUCE_COUNT_FALSE", groupByFields: ["resource.label.*"] }],
    },
  };
}

function validateConditions(raw: unknown): Record<string, unknown>[] | string {
  if (!Array.isArray(raw) || raw.length === 0 || raw.length > 5) return "conditions must list 1-5 alert conditions";
  const conditions: Record<string, unknown>[] = [];
  for (const entry of raw) {
    if (!entry || typeof entry !== "object" || Array.isArray(entry)) return "each condition must be an object";
    const row = entry as Record<string, unknown>;
    if (Object.keys(row).some((key) => !["displayName", "filter", "comparison", "thresholdValue", "duration", "alignmentPeriod", "perSeriesAligner", "crossSeriesReducer"].includes(key))) {
      return "condition options are displayName, filter, comparison, thresholdValue, duration, alignmentPeriod, perSeriesAligner, crossSeriesReducer";
    }
    const name = parseDisplayName(row.displayName);
    if (!name) return "condition.displayName must be 1-200 characters";
    if (typeof row.filter !== "string" || !row.filter.trim() || row.filter.length > 1_000 || hasControlChars(row.filter)) {
      return "condition.filter must be a non-empty Monitoring filter up to 1000 characters";
    }
    const comparison = typeof row.comparison === "string" ? row.comparison : "";
    if (!COMPARISONS.has(comparison)) return `condition.comparison must be one of ${[...COMPARISONS].join(", ")}`;
    if (typeof row.thresholdValue !== "number" || !Number.isFinite(row.thresholdValue)) return "condition.thresholdValue must be a finite number";
    const duration = typeof row.duration === "string" && DURATION.test(row.duration) ? row.duration : undefined;
    if (!duration) return "condition.duration must be seconds like 60s or 300s";
    const aggregation: Record<string, unknown> = {};
    if (row.alignmentPeriod !== undefined) {
      if (typeof row.alignmentPeriod !== "string" || !DURATION.test(row.alignmentPeriod)) return "condition.alignmentPeriod must be seconds like 60s";
      aggregation.alignmentPeriod = row.alignmentPeriod;
    }
    if (row.perSeriesAligner !== undefined) {
      if (typeof row.perSeriesAligner !== "string" || !ALIGNERS.has(row.perSeriesAligner)) return `condition.perSeriesAligner must be one of ${[...ALIGNERS].join(", ")}`;
      aggregation.perSeriesAligner = row.perSeriesAligner;
    }
    if (row.crossSeriesReducer !== undefined) {
      if (typeof row.crossSeriesReducer !== "string" || !REDUCERS.has(row.crossSeriesReducer)) return `condition.crossSeriesReducer must be one of ${[...REDUCERS].join(", ")}`;
      aggregation.crossSeriesReducer = row.crossSeriesReducer;
    }
    conditions.push({
      displayName: name,
      conditionThreshold: {
        filter: row.filter.trim(),
        comparison,
        thresholdValue: row.thresholdValue,
        duration,
        ...(Object.keys(aggregation).length ? { aggregations: [aggregation] } : {}),
      },
    });
  }
  return conditions;
}

function parseAlertPolicyPayload(raw: Record<string, unknown>, isUpdate: boolean): { body: Record<string, unknown>; mask: string[] } | string {
  const body: Record<string, unknown> = {};
  const mask: string[] = [];
  if (raw.displayName !== undefined) {
    const name = parseDisplayName(raw.displayName);
    if (!name) return "displayName must be 1-200 characters without control characters";
    body.displayName = name;
    mask.push("display_name");
  } else if (!isUpdate) {
    return "displayName is required";
  }
  if (raw.combiner !== undefined) {
    if (typeof raw.combiner !== "string" || !COMBINERS.has(raw.combiner)) return `combiner must be one of ${[...COMBINERS].join(", ")}`;
    body.combiner = raw.combiner;
    mask.push("combiner");
  } else if (!isUpdate) {
    body.combiner = "OR";
  }
  if (raw.enabled !== undefined) {
    if (typeof raw.enabled !== "boolean") return "enabled must be a boolean";
    body.enabled = raw.enabled;
    mask.push("enabled");
  } else if (!isUpdate) {
    body.enabled = true;
  }
  if (raw.notificationChannels !== undefined) {
    const channels = validateNotificationChannels(raw.notificationChannels);
    if (typeof channels === "string") return channels;
    body.notificationChannels = channels;
    mask.push("notification_channels");
  }
  if (raw.documentation !== undefined) {
    if (typeof raw.documentation !== "string" || raw.documentation.length > 2_000) return "documentation must be a string up to 2000 characters";
    body.documentation = { content: raw.documentation, mimeType: "text/markdown" };
    mask.push("documentation");
  }
  if (raw.autoClose !== undefined) {
    if (typeof raw.autoClose !== "string" || !DURATION.test(raw.autoClose) || Number(raw.autoClose.slice(0, -1)) < 1_800) {
      return "autoClose must be a duration in seconds of at least 1800s";
    }
    body.alertStrategy = { autoClose: raw.autoClose };
    mask.push("alert_strategy");
  }
  if (raw.uptimeCheckId !== undefined && raw.conditions !== undefined) return "specify either uptimeCheckId or conditions, not both";
  if (raw.uptimeCheckId !== undefined) {
    if (typeof raw.uptimeCheckId !== "string" || !RESOURCE_ID.test(raw.uptimeCheckId)) return "uptimeCheckId must be a valid uptime check ID";
    const duration = raw.duration ?? "120s";
    if (typeof duration !== "string" || !DURATION.test(duration)) return "duration must be seconds like 60s or 120s";
    const thresholdValue = raw.thresholdValue ?? 1;
    if (typeof thresholdValue !== "number" || !Number.isFinite(thresholdValue)) return "thresholdValue must be a finite number";
    const comparison = raw.comparison ?? "COMPARISON_GT";
    if (typeof comparison !== "string" || !COMPARISONS.has(comparison)) return `comparison must be one of ${[...COMPARISONS].join(", ")}`;
    body.conditions = [buildUptimeCondition(raw.uptimeCheckId, duration, thresholdValue, comparison, `Uptime check ${raw.uptimeCheckId} failed`)];
    mask.push("conditions");
  } else if (raw.conditions !== undefined) {
    const conditions = validateConditions(raw.conditions);
    if (typeof conditions === "string") return conditions;
    body.conditions = conditions;
    mask.push("conditions");
  } else if (!isUpdate) {
    return "specify uptimeCheckId or conditions";
  }
  if (isUpdate && mask.length === 0) return "provide at least one alert policy field to update";
  return { body, mask };
}

function parseMonitoringListUrl(projectId: string, resource: string, pageToken?: string): URL {
  const url = new URL(`${MONITORING_BASE}/${projectId}/${resource}`);
  url.searchParams.set("pageSize", String(PAGE_SIZE));
  if (pageToken) url.searchParams.set("pageToken", pageToken);
  return url;
}

function monitoringDeleteAction(resource: string, label: string, title: string, rowLabel: string, consolePath: string): ConnectorAction {
  return {
    effect: "write",
    requires: ["oauthToken"],
    parse: (statement) => parseScopedId(statement, RESOURCE_ID, label, true),
    async execute({ credentials, authorizeWrite }, input) {
      await authorizeWrite?.();
      await request(credentials, `${MONITORING_BASE}/${input.project}/${resource}/${encodeURIComponent(input.id!)}`,
        undefined, undefined, "DELETE");
      return report(title, [columns(rowLabel, `projects/${input.project}/${resource}/${input.id}`)], {},
        `https://console.cloud.google.com/monitoring/${consolePath}?project=${input.project}`);
    },
  };
}

function monitoringListAction(
  resource: string,
  titleSuffix: string,
  consolePath: string,
  formatRow: (row: Record<string, unknown>) => string,
): ConnectorAction {
  return {
    effect: "read",
    requires: ["oauthToken"],
    parse: parsePagedProject,
    async execute({ credentials }, input) {
      const result = await request(credentials, parseMonitoringListUrl(input.project!, resource, input.pageToken));
      const rows = list(result, resource).map((value) => formatRow(record(value)));
      appendNextPageToken(rows, result);
      return report(`${input.project} ${titleSuffix}`, rows, result,
        `https://console.cloud.google.com/monitoring/${consolePath}?project=${input.project}`);
    },
  };
}

const ALERT_POLICY_KEYS = ["displayName", "combiner", "enabled", "notificationChannels", "uptimeCheckId",
  "duration", "thresholdValue", "comparison", "conditions", "documentation", "autoClose"] as const;

export const GCP_MONITORING_ACTIONS: Record<string, ConnectorAction> = {
  list_uptime_checks: monitoringListAction("uptimeCheckConfigs", "uptime checks (name, displayName, host, probe, period, timeout)", "uptime", (row) => {
    const host = text(record(record(row.monitoredResource).labels).host) || "-";
    const probe = row.tcpCheck
      ? `tcp:${text(record(row.tcpCheck).port)}`
      : row.httpCheck
        ? `${record(row.httpCheck).useSsl === true ? "https" : "http"}:${text(record(row.httpCheck).port)}${text(record(row.httpCheck).path) || "/"}`
        : "-";
    return columns(row.name, row.displayName, host, probe, row.period, row.timeout);
  }),
  create_uptime_check: {
    effect: "write",
    requires: ["oauthToken"],
    parse(statement) {
      const ctx = parseProjectJson(statement, ["displayName", "host", "protocol", "port", "path", "period", "timeout", "selectedRegions", "acceptedResponseStatusCodes"]);
      if (typeof ctx === "string") return ctx;
      const { raw } = ctx;
      const displayName = parseDisplayName(raw.displayName);
      if (!displayName) return "displayName must be 1-200 characters without control characters";
      if (typeof raw.host !== "string" || !isValidUptimeHost(raw.host)) return "host must be a public hostname or public IPv4 address";
      const protocol = typeof raw.protocol === "string" ? raw.protocol.toLowerCase() : "https";
      if (!["https", "http", "tcp"].includes(protocol)) return "protocol must be https, http or tcp";
      const port = raw.port ?? (protocol === "http" ? 80 : 443);
      if (typeof port !== "number" || !Number.isSafeInteger(port) || port < 1 || port > 65535) return "port must be a whole number from 1 to 65535";
      const period = raw.period ?? "60s";
      if (typeof period !== "string" || !PERIODS.has(period)) return `period must be one of ${[...PERIODS].join(", ")}`;
      const timeout = validateTimeout(raw.timeout ?? "10s");
      if (!timeout) return "timeout must be seconds from 1s to 60s";
      const config: Record<string, unknown> = {
        displayName,
        monitoredResource: { type: "uptime_url", labels: { project_id: ctx.project, host: raw.host.trim().toLowerCase() } },
        period,
        timeout,
      };
      if (protocol === "tcp") {
        config.tcpCheck = { port };
      } else {
        const path = raw.path ?? "/";
        if (typeof path !== "string" || !path.startsWith("/") || path.length > 500 || hasControlChars(path)) {
          return "path must start with / and be at most 500 characters";
        }
        const httpCheck: Record<string, unknown> = { requestMethod: "GET", path, port, useSsl: protocol === "https", validateSsl: protocol === "https" };
        if (raw.acceptedResponseStatusCodes !== undefined) {
          const codes = validateStatusCodes(raw.acceptedResponseStatusCodes);
          if (typeof codes === "string") return codes;
          httpCheck.acceptedResponseStatusCodes = codes;
        }
        config.httpCheck = httpCheck;
      }
      if (raw.selectedRegions !== undefined) {
        const regions = validateRegions(raw.selectedRegions);
        if (typeof regions === "string") return regions;
        config.selectedRegions = regions;
      }
      return { project: ctx.project, body: JSON.stringify(config) };
    },
    async execute({ credentials, authorizeWrite }, input) {
      await authorizeWrite?.();
      const result = await request(credentials, `${MONITORING_BASE}/${input.project}/uptimeCheckConfigs`, JSON.parse(input.body!));
      return report("Created Cloud Monitoring uptime check", [
        columns("Name", result.name),
        columns("Display name", result.displayName),
        columns("Period / Timeout", `${text(result.period)} / ${text(result.timeout)}`),
      ], {}, `https://console.cloud.google.com/monitoring/uptime?project=${input.project}`);
    },
  },
  update_uptime_check: {
    effect: "write",
    requires: ["oauthToken"],
    parse(statement) {
      const ctx = parseScopedJson(statement, RESOURCE_ID, "uptime-check-id", ["displayName", "port", "path", "period", "timeout", "selectedRegions", "acceptedResponseStatusCodes"]);
      if (typeof ctx === "string") return ctx;
      const { raw } = ctx;
      const patch: Record<string, unknown> = {};
      if (raw.displayName !== undefined) {
        const name = parseDisplayName(raw.displayName);
        if (!name) return "displayName must be 1-200 characters without control characters";
        patch.displayName = name;
      }
      if (raw.port !== undefined) {
        if (typeof raw.port !== "number" || !Number.isSafeInteger(raw.port) || raw.port < 1 || raw.port > 65535) return "port must be a whole number from 1 to 65535";
        patch.port = raw.port;
      }
      if (raw.path !== undefined) {
        if (typeof raw.path !== "string" || !raw.path.startsWith("/") || raw.path.length > 500 || hasControlChars(raw.path)) {
          return "path must start with / and be at most 500 characters";
        }
        patch.path = raw.path;
      }
      if (raw.period !== undefined) {
        if (typeof raw.period !== "string" || !PERIODS.has(raw.period)) return `period must be one of ${[...PERIODS].join(", ")}`;
        patch.period = raw.period;
      }
      if (raw.timeout !== undefined) {
        const timeout = validateTimeout(raw.timeout);
        if (!timeout) return "timeout must be seconds from 1s to 60s";
        patch.timeout = timeout;
      }
      if (raw.selectedRegions !== undefined) {
        const regions = validateRegions(raw.selectedRegions);
        if (typeof regions === "string") return regions;
        patch.selectedRegions = regions;
      }
      if (raw.acceptedResponseStatusCodes !== undefined) {
        const codes = validateStatusCodes(raw.acceptedResponseStatusCodes);
        if (typeof codes === "string") return codes;
        patch.acceptedResponseStatusCodes = codes;
      }
      if (Object.keys(patch).length === 0) return "provide at least one field to update";
      return { project: ctx.project, id: ctx.id, patch: JSON.stringify(patch) };
    },
    async execute({ credentials, authorizeWrite }, input) {
      const resourcePath = `${MONITORING_BASE}/${input.project}/uptimeCheckConfigs/${encodeURIComponent(input.id!)}`;
      const current = await request(credentials, resourcePath);
      const patch = JSON.parse(input.patch!) as Record<string, unknown>;
      const body: Record<string, unknown> = {};
      const mask: string[] = [];
      if (patch.displayName !== undefined) { body.displayName = patch.displayName; mask.push("display_name"); }
      if (patch.period !== undefined) { body.period = patch.period; mask.push("period"); }
      if (patch.timeout !== undefined) { body.timeout = patch.timeout; mask.push("timeout"); }
      if (patch.selectedRegions !== undefined) { body.selectedRegions = patch.selectedRegions; mask.push("selected_regions"); }
      if (patch.port !== undefined || patch.path !== undefined || patch.acceptedResponseStatusCodes !== undefined) {
        if (current.tcpCheck) {
          if (patch.path !== undefined || patch.acceptedResponseStatusCodes !== undefined) {
            throw new ProviderRequestError(400, "path and acceptedResponseStatusCodes apply only to HTTP/HTTPS uptime checks");
          }
          body.tcpCheck = { ...record(current.tcpCheck), ...(patch.port !== undefined ? { port: patch.port } : {}) };
          mask.push("tcp_check");
        } else if (current.httpCheck) {
          body.httpCheck = {
            ...record(current.httpCheck),
            ...(patch.port !== undefined ? { port: patch.port } : {}),
            ...(patch.path !== undefined ? { path: patch.path } : {}),
            ...(patch.acceptedResponseStatusCodes !== undefined ? { acceptedResponseStatusCodes: patch.acceptedResponseStatusCodes } : {}),
          };
          mask.push("http_check");
        } else {
          throw new ProviderRequestError(409, "Uptime check has neither httpCheck nor tcpCheck");
        }
      }
      await authorizeWrite?.();
      const url = new URL(resourcePath);
      url.searchParams.set("updateMask", mask.join(","));
      const result = await request(credentials, url, body, undefined, "PATCH");
      return report("Updated Cloud Monitoring uptime check", [
        columns("Name", result.name ?? `projects/${input.project}/uptimeCheckConfigs/${input.id}`),
        columns("Display name", result.displayName),
        columns("Updated fields", mask.join(", ")),
      ], {}, `https://console.cloud.google.com/monitoring/uptime?project=${input.project}`);
    },
  },
  delete_uptime_check: monitoringDeleteAction("uptimeCheckConfigs", "uptime-check-id", "Deleted Cloud Monitoring uptime check", "Uptime check", "uptime"),
  list_notification_channels: monitoringListAction("notificationChannels", "notification channels (name, type, displayName, enabled, destination)", "alerting/notifications", (row) => {
    const labels = record(row.labels);
    const destination = labels.url ? redactUrl(labels.url) : text(labels.email_address) || "-";
    return columns(row.name, row.type, row.displayName, row.enabled === false ? "disabled" : "enabled", destination);
  }),
  create_notification_channel: {
    effect: "write",
    requires: ["oauthToken"],
    parse(statement): Record<string, string> | string {
      const ctx = parseProjectJson(statement, ["type", "displayName", "target", "url", "emailAddress", "enabled"]);
      if (typeof ctx === "string") return ctx;
      const { raw } = ctx;
      const type = raw.type;
      if (type !== "webhook_tokenauth" && type !== "email") return "type must be webhook_tokenauth or email";
      const displayName = parseDisplayName(raw.displayName);
      if (!displayName) return "displayName must be 1-200 characters without control characters";
      if (raw.enabled !== undefined && typeof raw.enabled !== "boolean") return "enabled must be a boolean";
      if (type === "webhook_tokenauth") {
        if (raw.emailAddress !== undefined) return "emailAddress applies only to email channels";
        const useSpaceIngress = raw.target === "xmatrix";
        if (raw.target !== undefined && !useSpaceIngress) return 'target must be "xmatrix"';
        if (useSpaceIngress && raw.url !== undefined) return 'specify either target:"xmatrix" or url, not both';
        if (useSpaceIngress) {
          return {
            project: ctx.project,
            target: "xmatrix",
            body: JSON.stringify({ type, displayName, enabled: raw.enabled ?? true, labels: {} }),
          };
        }
        if (typeof raw.url !== "string" || raw.url.length > 2_000) {
          return 'webhook_tokenauth requires target:"xmatrix" or a credential-free public https url';
        }
        let parsed: URL;
        try { parsed = new URL(raw.url); } catch { return "url must be a valid public https URL"; }
        if (!isPublicHttpsUrl(parsed) || parsed.username || parsed.password || parsed.search || parsed.hash) {
          return 'url must be a public https URL without query parameters or embedded credentials; use target:"xmatrix" for this Space';
        }
        return {
          project: ctx.project,
          body: JSON.stringify({ type, displayName, enabled: raw.enabled ?? true, labels: { url: parsed.toString() } }),
        };
      }
      if (raw.target !== undefined || raw.url !== undefined) return "target and url apply only to webhook_tokenauth channels";
      if (typeof raw.emailAddress !== "string" || raw.emailAddress.length > 254 || !EMAIL.test(raw.emailAddress.trim())) {
        return "email channel requires a valid emailAddress";
      }
      return {
        project: ctx.project,
        body: JSON.stringify({ type, displayName, enabled: raw.enabled ?? true, labels: { email_address: raw.emailAddress.trim() } }),
      };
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
      const destination = isSpaceIngress
        ? "xMatrix Space ingress (authenticated)"
        : labels.url ? redactUrl(labels.url) : text(labels.email_address);
      return report("Created Cloud Monitoring notification channel", [
        columns("Name", result.name),
        columns("Type", result.type ?? body.type),
        columns("Display name", result.displayName ?? body.displayName),
        columns("Destination", destination),
      ], {}, `https://console.cloud.google.com/monitoring/alerting/notifications?project=${input.project}`);
    },
  },
  delete_notification_channel: {
    effect: "write",
    requires: ["oauthToken"],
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
    effect: "write",
    requires: ["oauthToken"],
    parse(statement) {
      const ctx = parseProjectJson(statement, ALERT_POLICY_KEYS);
      if (typeof ctx === "string") return ctx;
      const parsed = parseAlertPolicyPayload(ctx.raw, false);
      return typeof parsed === "string" ? parsed : { project: ctx.project, body: JSON.stringify(parsed.body) };
    },
    async execute({ credentials, authorizeWrite }, input) {
      await authorizeWrite?.();
      const result = await request(credentials, `${MONITORING_BASE}/${input.project}/alertPolicies`, JSON.parse(input.body!));
      return report("Created Cloud Monitoring alert policy", [
        columns("Name", result.name),
        columns("Display name", result.displayName),
        columns("Enabled", result.enabled === false ? "disabled" : "enabled"),
      ], {}, `https://console.cloud.google.com/monitoring/alerting?project=${input.project}`);
    },
  },
  update_alert_policy: {
    effect: "write",
    requires: ["oauthToken"],
    parse(statement) {
      const ctx = parseScopedJson(statement, RESOURCE_ID, "policy-id", ALERT_POLICY_KEYS);
      if (typeof ctx === "string") return ctx;
      const parsed = parseAlertPolicyPayload(ctx.raw, true);
      return typeof parsed === "string" ? parsed : { project: ctx.project, id: ctx.id, body: JSON.stringify(parsed.body), mask: parsed.mask.join(",") };
    },
    async execute({ credentials, authorizeWrite }, input) {
      await authorizeWrite?.();
      const url = new URL(`${MONITORING_BASE}/${input.project}/alertPolicies/${encodeURIComponent(input.id!)}`);
      url.searchParams.set("updateMask", input.mask!);
      const result = await request(credentials, url, JSON.parse(input.body!), undefined, "PATCH");
      return report("Updated Cloud Monitoring alert policy", [
        columns("Name", result.name ?? `projects/${input.project}/alertPolicies/${input.id}`),
        columns("Display name", result.displayName),
        columns("Updated fields", input.mask),
      ], {}, `https://console.cloud.google.com/monitoring/alerting?project=${input.project}`);
    },
  },
  delete_alert_policy: monitoringDeleteAction("alertPolicies", "policy-id", "Deleted Cloud Monitoring alert policy", "Alert policy", "alerting"),
};
