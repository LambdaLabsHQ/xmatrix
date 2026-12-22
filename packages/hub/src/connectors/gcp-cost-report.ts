import type { ConnectorAction, ConnectorActionStatement } from "./provider";
import { ProviderRequestError } from "./http";
import { record, text } from "./event-format";
import { columns, gcpAction, GCP_PROJECT, list, optionsJson, project, report, request, validateGooglePageToken } from "./gcp-common";

const ID = /^[a-z][a-z0-9-]{0,61}[a-z0-9]$|^[a-z]$/u;
const OPERATION = /^[A-Za-z0-9_-]{1,200}$/u;
const DIMENSIONS: Record<string, string[]> = {
  total: ["project"],
  product: ["project", "product_display_name"],
  month: ["project", "month"],
  month_product: ["project", "product_display_name", "month"],
  day: ["project", "day"],
  sku: ["location", "product_display_name", "project", "sku"],
};
const ALLOWED_COLUMNS = new Set([...Object.values(DIMENSIONS).flat(), "cost"]);
const base = (projectId: string) => `https://appoptimize.googleapis.com/v1beta/projects/${projectId}/locations/global`;

function createOptions(statement: ConnectorActionStatement): Record<string, string> | string {
  const target = project(statement);
  if (typeof target === "string") return target;
  const raw = optionsJson(statement, ["from", "to", "groupBy", "reportId"], true);
  if (typeof raw === "string") return raw;
  const now = Date.now();
  const from = raw.from ?? new Date(now - 7 * 86_400_000).toISOString();
  const to = raw.to ?? new Date(now).toISOString();
  const validTs = (v: unknown) => typeof v === "string" &&
    /^20[0-9]{2}-[0-9]{2}-[0-9]{2}T[0-9]{2}:[0-9]{2}:[0-9]{2}(?:\.[0-9]{3})?Z$/u.test(v) &&
    Number.isFinite(Date.parse(v)) && new Date(v).toISOString().replace(".000Z", "Z") === v.replace(".000Z", "Z");
  if (!validTs(from) || !validTs(to) || Date.parse(String(from)) < now - 90 * 86_400_000 ||
      Date.parse(String(to)) > now + 86_400_000 || Date.parse(String(to)) <= Date.parse(String(from))) {
    return "from/to must be UTC RFC3339 timestamps, to exclusive, from within the last 90 days and to at most one day ahead";
  }
  const groupBy = raw.groupBy ?? "product";
  if (typeof groupBy !== "string" || !Object.hasOwn(DIMENSIONS, groupBy)) return `groupBy must be ${Object.keys(DIMENSIONS).join(", ")}`;
  if (raw.reportId !== undefined && (typeof raw.reportId !== "string" || !ID.test(raw.reportId))) return "reportId must be a lowercase resource ID up to 63 characters";
  return { ...target, from: String(from), to: String(to), groupBy, ...(raw.reportId ? { reportId: String(raw.reportId) } : {}) };
}

function named(statement: ConnectorActionStatement, operation = false): Record<string, string> | string {
  const parts = statement.target.split("/");
  if (parts.length !== 2 || !GCP_PROJECT.test(parts[0]!) || !(operation ? OPERATION : ID).test(parts[1]!)) {
    return `use <project>/<${operation ? "operation" : "report"}-id>`;
  }
  const raw = optionsJson(statement, operation ? [] : ["pageToken"], true);
  if (typeof raw === "string") return raw;
  const pageToken = validateGooglePageToken(raw.pageToken);
  if (pageToken === null) return "pageToken must be a bounded Google continuation token";
  return { project: parts[0]!, id: parts[1]!, ...(pageToken ? { pageToken } : {}) };
}

function amount(value: unknown): string {
  const money = record(value);
  const currency = money.currency_code ?? money.currencyCode;
  const units = money.units ?? "0";
  const nanos = money.nanos ?? 0;
  if (typeof currency !== "string" || !/^[A-Z]{3}$/u.test(currency) || typeof units !== "string" || !/^-?[0-9]{1,20}$/u.test(units) ||
      typeof nanos !== "number" || !Number.isInteger(nanos) || Math.abs(nanos) >= 1_000_000_000) {
    throw new ProviderRequestError(502, "App Optimize returned an invalid cost amount");
  }
  const total = BigInt(units) * 1_000_000_000n + BigInt(nanos);
  const abs = total < 0n ? -total : total;
  const frac = String(abs % 1_000_000_000n).padStart(9, "0").replace(/0+$/u, "");
  return `${currency} ${total < 0n ? "-" : ""}${abs / 1_000_000_000n}${frac ? `.${frac}` : ""}`;
}

export const GCP_COST_REPORT_ACTIONS: Record<string, ConnectorAction> = {
  create_cost_report: gcpAction("write", createOptions, async ({ credentials }, input) => {
    const id = input.reportId ?? `xm-cost-${crypto.randomUUID()}`;
    const result = await request(credentials, `${base(input.project!)}/reports?reportId=${id}`, {
      scopes: [{ project: `projects/${input.project}` }], dimensions: DIMENSIONS[input.groupBy!], metrics: ["cost"],
      filter: `hour >= timestamp(${JSON.stringify(input.from)}) && hour < timestamp(${JSON.stringify(input.to)})`,
    });
    if (result.error) throw new ProviderRequestError(502, `App Optimize report creation failed (code ${text(record(result.error).code)})`);
    return report("App Optimize cost report requested (gross costs before credits)", [
      columns("Report target", `${input.project}/${id}`), columns("Operation", result.name),
      columns("State", result.done === true ? "ready" : "pending"),
      columns("UTC interval, to exclusive", input.from, input.to), columns("Grouping", input.groupBy),
      "Time dimensions use Pacific Time and can expand the interval to whole periods. Reports expire after 24 hours.",
    ], {});
  }),
  read_cost_operation: gcpAction("read", (s) => named(s, true), async ({ credentials }, input) => {
    const result = await request(credentials, `${base(input.project!)}/operations/${input.id}`);
    return report("App Optimize cost report operation", [
      columns("State", result.error ? "failed" : result.done === true ? "ready" : "pending"),
      ...(result.error ? [columns("Error code", record(result.error).code)] : [columns("Report", record(result.response).name)]),
    ], {});
  }),
  read_cost_report: gcpAction("read", (s) => named(s), async ({ credentials }, input) => {
    const name = `projects/${input.project}/locations/global/reports/${input.id}`;
    const metadata = await request(credentials, `https://appoptimize.googleapis.com/v1beta/${name}`);
    const metrics = Array.isArray(metadata.metrics) ? metadata.metrics : [];
    const scopes = Array.isArray(metadata.scopes) ? metadata.scopes : [];
    if (metadata.name !== name || metrics.length !== 1 || metrics[0] !== "cost" || scopes.length > 1 ||
        scopes.some((s) => record(s).project !== `projects/${input.project}` || record(s).application !== undefined)) {
      throw new ProviderRequestError(400, "report must contain only costs scoped to this project");
    }
    const result = await request(credentials, `https://appoptimize.googleapis.com/v1beta/${name}:read`, {
      pageSize: 30, ...(input.pageToken ? { pageToken: input.pageToken } : {}),
    });
    if (result.nextPageToken === undefined && result.next_page_token !== undefined) result.nextPageToken = result.next_page_token;
    const names = list(result, "columns").map((v) => text(record(v).name));
    if (!names.includes("cost") || names.some((c) => !ALLOWED_COLUMNS.has(c))) {
      throw new ProviderRequestError(502, "App Optimize returned an unsupported cost schema");
    }
    const rows = list(result, "rows").map((v) => {
      if (!Array.isArray(v) || v.length !== names.length) throw new ProviderRequestError(502, "App Optimize returned a malformed cost row");
      return columns(...v.map((cell, i) => names[i] === "cost" ? amount(cell) : text(cell)));
    });
    const output = [columns("Scope", input.project), columns("Filter", metadata.filter), columns("Expires", metadata.expireTime), names.join("\t"), ...rows];
    if (!rows.length) output.push("No reported rows; this does not establish zero spend.");
    if (result.nextPageToken) output.push(columns("Next pageToken", result.nextPageToken), "This page is incomplete; do not sum it as the project total.");
    output.push("Gross contract-price costs before credits, not invoice/net totals. Usage can be delayed more than 24 "
      + "hours. Time groups use Pacific Time and can expand to full periods.");
    return report("App Optimize project cost data", output, result);
  }),
};
