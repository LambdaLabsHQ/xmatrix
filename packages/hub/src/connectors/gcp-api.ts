import { ProviderRequestError } from "./http";
import { record, text } from "./event-format";
import type { ConnectorAction, ConnectorActionStatement } from "./provider";
import {
  columns, gcpAction, GCP_PROJECT, hasControlChars, isIntInRange, list, listRecords,
  optionsJson, PAGE_SIZE, project, projectOnly, report, request,
} from "./gcp-common";
import { GCP_ANALYSIS_ACTIONS } from "./gcp-analysis";
import { GCP_API_KEY_ACTIONS } from "./gcp-api-keys";
import { GCP_BILLING_ACTIONS } from "./gcp-billing";
import { GCP_CALLER_ACTIONS } from "./gcp-caller";
import { GCP_COMPUTE_ACTIONS } from "./gcp-compute";
import { GCP_COST_REPORT_ACTIONS } from "./gcp-cost-report";
import { GCP_DNS_ACTIONS } from "./gcp-dns";
import { GCP_MONITORING_ACTIONS } from "./gcp-monitoring";
import { GCP_SERVICE_ACTIONS } from "./gcp-services";

const REGION = /^[a-z]+-[a-z]+[1-9][0-9]?$/u;
const SERVICE = /^[a-z][a-z0-9-]{0,61}[a-z0-9]$|^[a-z]$/u;
const MAX_MINUTES = 10_080;
const SEVERITIES = ["DEFAULT", "DEBUG", "INFO", "NOTICE", "WARNING", "ERROR", "CRITICAL", "ALERT", "EMERGENCY"];
type Credentials = Readonly<Record<string, string>>;

function runTarget(statement: ConnectorActionStatement, service: boolean) {
  const parts = statement.target.split("/");
  return !statement.text.trim() && parts.length === (service ? 3 : 2) && GCP_PROJECT.test(parts[0]!) &&
    REGION.test(parts[1]!) && (!service || SERVICE.test(parts[2]!))
    ? { project: parts[0]!, region: parts[1]!, ...(service ? { service: parts[2]! } : {}) }
    : `use <project>/<region>${service ? "/<service>" : ""}`;
}

function options(statement: ConnectorActionStatement, metrics: boolean): Record<string, string> | string {
  const target = project(statement);
  if (typeof target === "string") return target;
  const raw = optionsJson(statement, metrics ? ["minutes", "metric"] : ["minutes", "severity", "service", "text"], true, 2_000);
  if (typeof raw === "string") return raw;
  const minutes = raw.minutes ?? 60;
  if (!isIntInRange(minutes, 1, MAX_MINUTES)) return `minutes must be a whole number from 1 to ${MAX_MINUTES}`;
  if (metrics) {
    if (typeof raw.metric !== "string" || raw.metric.length > 200 || !/^[a-z][a-z0-9_.]+\/[A-Za-z0-9_./]+$/u.test(raw.metric)) {
      return "name a metric type, e.g. compute.googleapis.com/instance/cpu/utilization";
    }
    return { ...target, minutes: String(minutes), metric: raw.metric };
  }
  const severity = raw.severity ?? "DEFAULT";
  if (typeof severity !== "string" || !SEVERITIES.includes(severity)) return "severity must be a Google Cloud log severity, e.g. ERROR";
  if (raw.service !== undefined && (typeof raw.service !== "string" || !SERVICE.test(raw.service))) return "service must be a Cloud Run service name";
  if (raw.text !== undefined && (typeof raw.text !== "string" || raw.text.length > 200 || hasControlChars(raw.text))) {
    return "text must be at most 200 characters without control characters";
  }
  return {
    ...target, minutes: String(minutes), severity,
    ...(raw.service ? { service: String(raw.service) } : {}),
    ...(raw.text ? { text: String(raw.text) } : {}),
  };
}

const projects = (credentials: Credentials) =>
  request(credentials, `https://cloudresourcemanager.googleapis.com/v3/projects:search?pageSize=${PAGE_SIZE}`);

export async function verifyGcp(credentials: Credentials): Promise<void> {
  list(await projects(credentials), "projects");
}

export const GCP_ACTIONS: Record<string, ConnectorAction> = {
  ...GCP_BILLING_ACTIONS, ...GCP_SERVICE_ACTIONS, ...GCP_COST_REPORT_ACTIONS, ...GCP_ANALYSIS_ACTIONS,
  ...GCP_CALLER_ACTIONS, ...GCP_API_KEY_ACTIONS, ...GCP_DNS_ACTIONS, ...GCP_COMPUTE_ACTIONS, ...GCP_MONITORING_ACTIONS,

  list_projects: gcpAction("read",
    (s) => s.target === "*" && !s.text.trim() ? {} : "use @gcp:list_projects:*",
    async ({ credentials }) => {
      const result = await projects(credentials);
      return report(
        "Google Cloud projects (ID, name, state, resource name)",
        listRecords(result, "projects").map((r) => columns(r.projectId, r.displayName, r.state, r.name)),
        result,
      );
    },
  ),
  list_resources: gcpAction("read", projectOnly, async ({ credentials }, input) => {
    const result = await request(credentials, `https://cloudasset.googleapis.com/v1/projects/${input.project}:searchAllResources?pageSize=${PAGE_SIZE}`);
    return report(
      `${input.project} resources (name, type, location, state)`,
      listRecords(result, "results").map((r) => columns(r.name, r.assetType, r.location, r.state)),
      result, `https://console.cloud.google.com/asset-inventory?project=${input.project}`,
    );
  }),
  list_services: gcpAction("read", (s) => runTarget(s, false), async ({ credentials }, input) => {
    const url = `https://run.googleapis.com/v2/projects/${input.project}/locations/${input.region}/services?pageSize=${PAGE_SIZE}`;
    const result = await request(credentials, url);
    const rows = listRecords(result, "services").map((r) => columns(r.name, record(r.terminalCondition).state, r.latestReadyRevision));
    if (Array.isArray(result.unreachable) && result.unreachable.length) rows.push(columns("Unreachable regions", result.unreachable.join(", ")));
    return report("Cloud Run services (name, state, ready revision)", rows, result, `https://console.cloud.google.com/run?project=${input.project}`);
  }),
  read_service: gcpAction("read", (s) => runTarget(s, true), async ({ credentials }, input) => {
    const name = `projects/${input.project}/locations/${input.region}/services/${input.service}`;
    const result = await request(credentials, `https://run.googleapis.com/v2/${name}`);
    if (result.name !== name) throw new ProviderRequestError(502, "Google Cloud did not return the requested service");
    const c = record(result.terminalCondition);
    const rows = [
      columns("State", c.state, c.reason, c.message),
      columns("Ready revision", result.latestReadyRevision),
      columns("Created revision", result.latestCreatedRevision),
      columns("Reconciling", result.reconciling === true ? "yes" : "no"),
      ...listRecords(result, "trafficStatuses").map((r) => columns("Traffic", r.revision, r.percent, r.tag)),
    ];
    return report(name, rows, result, `https://console.cloud.google.com/run/detail/${input.region}/${input.service}/metrics?project=${input.project}`);
  }),
  query_logs: gcpAction("read", (s) => options(s, false), async ({ credentials }, input) => {
    const end = Date.now();
    const filter = [
      `timestamp >= ${JSON.stringify(new Date(end - Number(input.minutes) * 60_000).toISOString())}`,
      `timestamp <= ${JSON.stringify(new Date(end).toISOString())}`,
      `severity >= ${input.severity}`,
      ...(input.service ? ['resource.type = "cloud_run_revision"', `resource.labels.service_name = ${JSON.stringify(input.service)}`] : []),
      ...(input.text ? [`SEARCH(${JSON.stringify(input.text)})`] : []),
    ];
    const result = await request(credentials, "https://logging.googleapis.com/v2/entries:list", {
      resourceNames: [`projects/${input.project}`], filter: filter.join(" AND "), orderBy: "timestamp desc", pageSize: PAGE_SIZE,
    });
    const rows = listRecords(result, "entries").map((r) => {
      const msg = r.textPayload ?? record(r.jsonPayload).message ?? (r.jsonPayload ? JSON.stringify(r.jsonPayload)
        : "(structured/protobuf log; open Logs Explorer)");
      return columns(r.timestamp, r.severity, record(r.resource).type, msg);
    });
    return report(
      `${input.project} logs, last ${input.minutes} minutes (time, severity, resource, message)`,
      rows, result, `https://console.cloud.google.com/logs/query?project=${input.project}`,
    );
  }),
  query_metrics: gcpAction("read", (s) => options(s, true), async ({ credentials }, input) => {
    const end = Date.now();
    const url = new URL(`https://monitoring.googleapis.com/v3/projects/${input.project}/timeSeries`);
    url.search = new URLSearchParams({
      filter: `metric.type = ${JSON.stringify(input.metric)}`, view: "FULL", pageSize: String(PAGE_SIZE),
      "interval.startTime": new Date(end - Number(input.minutes) * 60_000).toISOString(), "interval.endTime": new Date(end).toISOString(),
    }).toString();
    const result = await request(credentials, url);
    const rows = listRecords(result, "timeSeries").map((r) => {
      const point = record(Array.isArray(r.points) ? r.points[0] : undefined), sample = record(point.value), dist = record(sample.distributionValue);
      return columns(
        record(r.resource).type, JSON.stringify(record(r.resource).labels ?? {}), JSON.stringify(record(r.metric).labels ?? {}),
        record(point.interval).endTime,
        sample.doubleValue ?? sample.int64Value ?? sample.boolValue ?? sample.stringValue ??
        (sample.distributionValue ? `count=${text(dist.count)} mean=${text(dist.mean)}` : "(no point)"),
      );
    });
    return report(
      `${input.project} ${input.metric}, last ${input.minutes} minutes (resource, labels, newest returned point)`,
      rows, result, `https://console.cloud.google.com/monitoring/metrics-explorer?project=${input.project}`,
    );
  }),
  list_alert_policies: gcpAction("read", projectOnly, async ({ credentials }, input) => {
    const result = await request(credentials, `https://monitoring.googleapis.com/v3/projects/${input.project}/alertPolicies?pageSize=${PAGE_SIZE}`);
    return report(
      `${input.project} alert policies (name, display name, enabled)`,
      listRecords(result, "alertPolicies").map((r) => columns(r.name, r.displayName, r.enabled === true ? "enabled" : "disabled")),
      result, `https://console.cloud.google.com/monitoring/alerting?project=${input.project}`,
    );
  }),
};
