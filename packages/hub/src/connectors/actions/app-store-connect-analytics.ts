import { readBoundedStream } from "@xmatrix/protocol";
import { ascCreate, inflateIfGzip, relation, type AppleResource, type AppStoreConnectApi } from "../app-store-connect-api";
import { record, text } from "../event-format";
import { isPublicHttpsUrl, ProviderRequestError } from "../http";
import type { ConnectorAction } from "../provider";
import { appAction, bundleId, MAX_OUTPUT } from "./app-store-connect";
import { asRecordList, quoteRetrievedText } from "./common";
import { cell, keyedOptions } from "./google-report";

const MAX_SEGMENT_BYTES = 2 * 1024 * 1024;
const MAX_INFLATED_BYTES = 16 * 1024 * 1024;
const MAX_SEGMENTS = 14;
const SEGMENT_TIMEOUT_MS = 25_000;
const PARALLEL = 4;
const TOP_ITEMS = 8;

interface ReportPreset {
  readonly category: "APP_STORE_ENGAGEMENT" | "APP_USAGE" | "COMMERCE" | "PERFORMANCE";
  readonly reportName: string;
  readonly label: string;
}

const REPORT_PRESETS: Readonly<Record<string, ReportPreset>> = {
  engagement: { category: "APP_STORE_ENGAGEMENT", reportName: "App Store Discovery and Engagement Standard", label: "Discovery & Engagement" },
  downloads: { category: "COMMERCE", reportName: "App Downloads Standard", label: "App Downloads" },
  installs: { category: "APP_USAGE", reportName: "App Store Installation and Deletion Standard", label: "Installations & Deletions" },
  sessions: { category: "APP_USAGE", reportName: "App Sessions Standard", label: "App Sessions" },
  crashes: { category: "APP_USAGE", reportName: "App Crashes", label: "App Crashes" },
  purchases: { category: "COMMERCE", reportName: "App Store Purchases Standard", label: "Purchases" },
  subscriptions: { category: "COMMERCE", reportName: "App Store Subscription Event Report Standard", label: "Subscription Events" },
  subscription_state: { category: "COMMERCE", reportName: "App Store Subscription State Report Standard", label: "Subscription State" },
};

const GRANULARITIES: Readonly<Record<string, "DAILY" | "WEEKLY" | "MONTHLY">> = { daily: "DAILY", weekly: "WEEKLY", monthly: "MONTHLY" };
const ANALYTICS_USAGE = "use <com.example.app> [report=engagement|downloads|installs|sessions|crashes|purchases|subscriptions|subscription_state|list] [granularity=daily|weekly|monthly] [days=1-31]";
const METRIC_TYPES = new Set(["all", "launch", "hang", "memory", "battery", "disk", "animation", "termination", "storage"]);

export function parseAnalyticsOptions(input: string): { report: string; granularity: "DAILY" | "WEEKLY" | "MONTHLY"; days: number } | string {
  const options = keyedOptions(input, ["report", "granularity", "days"], ANALYTICS_USAGE);
  if (typeof options === "string") return options;
  const report = (options.get("report") ?? "engagement").toLowerCase();
  if (report !== "list" && !Object.hasOwn(REPORT_PRESETS, report)) return ANALYTICS_USAGE;
  const granKey = (options.get("granularity") ?? "daily").toLowerCase(), granularity = GRANULARITIES[granKey];
  if (!granularity) return "granularity must be daily, weekly or monthly";
  const maxCount = granularity === "DAILY" ? 31 : 12, days = Number(options.get("days") ?? String(granularity === "DAILY" ? 7 : 4));
  if (!Number.isSafeInteger(days) || days < 1 || days > maxCount) return `days must be a whole number from 1 to ${maxCount} for ${granKey}`;
  return { report, granularity, days };
}

const allowedSegmentHost = (hostname: string): boolean => {
  const lower = hostname.toLowerCase();
  return lower.endsWith(".amazonaws.com") || lower.endsWith(".apple.com") || lower.endsWith(".mzstatic.com");
};

async function fetchSegmentTsv(rawUrl: string): Promise<string> {
  if (!URL.canParse(rawUrl)) throw new ProviderRequestError(502, "Apple returned an invalid analytics segment URL");
  const parsed = new URL(rawUrl);
  if (!isPublicHttpsUrl(parsed) || !allowedSegmentHost(parsed.hostname)) {
    throw new ProviderRequestError(502, "Apple analytics segment URL pointed outside allowed Apple/S3 storage hosts");
  }
  const signal = AbortSignal.timeout(SEGMENT_TIMEOUT_MS);
  const response = await fetch(parsed, { redirect: "manual", signal, headers: { "user-agent": "xMatrix-Connectors" } });
  const bytes = await readBoundedStream(response.body, MAX_SEGMENT_BYTES,
    () => new ProviderRequestError(502, "App Store analytics segment is too large"), signal);
  if (!response.ok) throw new ProviderRequestError(response.status, `Apple analytics segment download failed (HTTP ${response.status})`);
  return inflateIfGzip(bytes, MAX_INFLATED_BYTES, "App Store analytics segment inflated beyond limit", signal);
}

const pickReportRequest = (requests: AppleResource[]): AppleResource | undefined =>
  requests.find(r => text(r.attributes.accessType) === "ONGOING" && r.attributes.stoppedDueToInactivity !== true)
  ?? requests.find(r => text(r.attributes.accessType) === "ONGOING")
  ?? requests[0];

export function addCount(map: Map<string, number>, key: string, delta: number): void {
  const cleaned = key.trim();
  if (cleaned && delta) map.set(cleaned, (map.get(cleaned) ?? 0) + delta);
}

function appendTopBreakdowns(lines: string[], groups: ReadonlyArray<readonly [string, Map<string, number>]>): void {
  let separated = false;
  for (const [label, map] of groups) {
    const top = [...map].filter(([, c]) => c > 0).sort((a, b) => b[1] - a[1]).slice(0, TOP_ITEMS)
      .map(([n, c]) => `${cell(n)} ${Number.isInteger(c) ? c : c.toFixed(2)}`).join(", ");
    if (!top) continue;
    if (!separated) {
      lines.push("");
      separated = true;
    }
    lines.push(`${label}: ${top}`);
  }
}

export async function mapInBatches<T, R>(items: readonly T[], batchSize: number, run: (item: T) => Promise<R>): Promise<R[]> {
  const results: R[] = [];
  for (let start = 0; start < items.length; start += batchSize) {
    results.push(...await Promise.all(items.slice(start, start + batchSize).map(run)));
  }
  return results;
}

export function parseTsvLines(tsvChunks: string[]): { columns: string[]; rows: string[][] } {
  let columns: string[] = [];
  const rows: string[][] = [];
  for (const tsv of tsvChunks) {
    const lines = tsv.split(/\r?\n/u);
    if (!lines.length) continue;
    const header = (lines[0] ?? "").split("\t").map(n => n.trim());
    if (!columns.length && header.some(Boolean)) columns = header;
    for (let i = 1; i < lines.length; i += 1) {
      if (lines[i]!.trim()) rows.push(lines[i]!.split("\t"));
    }
  }
  return { columns, rows };
}

export function colIndex(columns: string[], ...candidates: string[]): number {
  const lower = columns.map(c => c.toLowerCase());
  for (const name of candidates) {
    const idx = lower.indexOf(name.toLowerCase());
    if (idx >= 0) return idx;
  }
  return -1;
}

function buildDateTable(
  header: string,
  byDate: Map<string, number[]>,
  formatRow: (label: string, values: number[]) => string,
  breakdowns: ReadonlyArray<readonly [string, Map<string, number>]>,
): string {
  const entries = [...byDate.entries()].sort((a, b) => b[0].localeCompare(a[0]));
  const total = entries[0] ? entries[0][1].map(() => 0) : [];
  const lines = [header];
  for (const [date, values] of entries) {
    values.forEach((v, i) => {
      total[i] = (total[i] ?? 0) + v;
    });
    lines.push(formatRow(date, values));
  }
  lines.push(formatRow("TOTAL", total));
  appendTopBreakdowns(lines, breakdowns);
  return lines.join("\n");
}

/** Aggregate Apple Analytics TSV rows into an operator-friendly table per report kind. */
export function summarizeAnalyticsTsv(preset: string, tsvChunks: string[]): string {
  const { columns, rows } = parseTsvLines(tsvChunks);
  if (!columns.length || !rows.length) return "(no rows in downloaded segments)";
  const dateCol = colIndex(columns, "Date"), territoryCol = colIndex(columns, "Territory");
  const sourceCol = colIndex(columns, "Source Type"), deviceCol = colIndex(columns, "Device"), versionCol = colIndex(columns, "App Version");
  const territories = new Map<string, number>();

  if (preset === "engagement" || preset === "downloads") {
    const isEngagement = preset === "engagement";
    const kindCol = colIndex(columns, isEngagement ? "Event" : "Download Type");
    const countsCol = colIndex(columns, "Counts"), uniqueCol = isEngagement ? colIndex(columns, "Unique Counts") : -1;
    const byDate = new Map<string, number[]>(), sources = new Map<string, number>(), extra = new Map<string, number>();
    const extraCol = isEngagement ? deviceCol : versionCol;
    for (const r of rows) {
      const date = (r[dateCol] ?? "").trim() || "-", kind = (r[kindCol] ?? "").trim().toLowerCase(), count = Number(r[countsCol]) || 0;
      const b = byDate.get(date) ?? [0, 0, 0, 0];
      if (isEngagement) {
        const unique = Number(r[uniqueCol]) || 0;
        if (kind.includes("impression")) {
          b[0]! += count;
          b[1]! += unique;
        } else if (kind.includes("page view")) {
          b[2]! += count;
          b[3]! += unique;
        }
      } else {
        if (kind.includes("first-time")) b[0]! += count;
        else if (kind.includes("redownload")) b[1]! += count;
        else if (kind.includes("update")) b[2]! += count;
        b[3]! += count;
      }
      byDate.set(date, b);
      if (sourceCol >= 0 && (isEngagement || kind.includes("first-time"))) addCount(sources, r[sourceCol] ?? "", count);
      if (territoryCol >= 0) addCount(territories, r[territoryCol] ?? "", count);
      if (extraCol >= 0) addCount(extra, r[extraCol] ?? "", count);
    }
    const pct = (pv: number, imp: number) => (imp > 0 ? `${((pv / imp) * 100).toFixed(1)}%` : "-");
    return buildDateTable(
      isEngagement ? "date\timpressions\tunique imp\tpage views\tunique views\tview/imp" : "date\tfirst-time\tredownloads\tupdates\ttotal",
      byDate,
      (label, d) => (isEngagement ? `${label}\t${d.join("\t")}\t${pct(d[2]!, d[0]!)}` : `${label}\t${d.join("\t")}`),
      [[isEngagement ? "top sources" : "first-time by source", sources], ["top territories", territories], [isEngagement ? "devices" : "top versions", extra]],
    );
  }

  const countCol = colIndex(columns, "Counts", "Sessions", "Total Session Duration", "Purchases", "Active Standard Price Subscriptions", "Quantity");
  const secondaryCol = colIndex(columns, "Unique Devices", "Unique Counts", "Active Devices", "Proceeds in USD");
  const eventCol = colIndex(columns, "Event", "State", "Purchase Type", "Download Type");
  const byDate = new Map<string, number[]>(), events = new Map<string, number>(), versions = new Map<string, number>();
  for (const r of rows) {
    const date = (dateCol >= 0 ? (r[dateCol] ?? "").trim() : "") || "-";
    const p = countCol >= 0 ? (Number(r[countCol]) || 0) : 1, s = secondaryCol >= 0 ? (Number(r[secondaryCol]) || 0) : 0;
    const b = byDate.get(date) ?? [0, 0];
    b[0]! += p;
    b[1]! += s;
    byDate.set(date, b);
    if (eventCol >= 0) addCount(events, r[eventCol] ?? "", p);
    if (territoryCol >= 0) addCount(territories, r[territoryCol] ?? "", p);
    if (versionCol >= 0) addCount(versions, r[versionCol] ?? "", p);
  }
  const pLabel = countCol >= 0 ? columns[countCol]! : "rows", sLabel = secondaryCol >= 0 ? columns[secondaryCol]! : "";
  const fmt = (n: number) => (Number.isInteger(n) ? String(n) : n.toFixed(2));
  return buildDateTable(
    sLabel ? `date\t${pLabel}\t${sLabel}` : `date\t${pLabel}`,
    byDate,
    (label, [p = 0, s = 0]) => (sLabel ? `${label}\t${fmt(p)}\t${fmt(s)}` : `${label}\t${fmt(p)}`),
    [[`by ${columns[eventCol]}`, events], ["top territories", territories], ["top versions", versions]],
  );
}

async function listAnalyticsReports(api: AppStoreConnectApi, requestId: string) {
  const pages = await Promise.all((["APP_STORE_ENGAGEMENT", "APP_USAGE", "COMMERCE", "PERFORMANCE"] as const).map(category =>
    api.listPreview(`/v1/analyticsReportRequests/${encodeURIComponent(requestId)}/reports`,
      { "filter[category]": category, "fields[analyticsReports]": "name,category", limit: "50" }, 1)));
  return { rows: pages.flatMap(p => p.rows), incomplete: pages.some(p => p.incomplete) };
}

export const APP_STORE_CONNECT_ANALYTICS_ACTIONS: Record<string, ConnectorAction> = {
  analytics: appAction("read", statement => {
    const app = bundleId(statement.target);
    if (!app) return ANALYTICS_USAGE;
    const options = parseAnalyticsOptions(statement.text);
    return typeof options === "string" ? options : { app, options: JSON.stringify(options) };
  }, async ({ api, app, input }) => {
    const options = JSON.parse(input.options!) as { report: string; granularity: "DAILY" | "WEEKLY" | "MONTHLY"; days: number };
    const reqList = await api.listPreview(`/v1/apps/${encodeURIComponent(app.id)}/analyticsReportRequests`,
      { "fields[analyticsReportRequests]": "accessType,stoppedDueToInactivity", limit: "50" }, 1);
    const active = pickReportRequest(reqList.rows);
    if (!active) {
      return `App Store Analytics Reports are not enabled yet for ${input.app}. Run @appstoreconnect:enable_analytics:${input.app} ongoing to start daily report generation (Apple typically delivers the first instances within 24 hours).`;
    }
    if (options.report === "list") {
      const { rows: reports, incomplete: reportsIncomplete } = await listAnalyticsReports(api, active.id);
      const reqLines = reqList.rows.map((r) =>
        `${r.id}\t${cell(r.attributes.accessType)}\t${r.attributes.stoppedDueToInactivity === true ? "stopped" : "active"}`,
      );
      const repLines = reports.map(r => `${cell(r.attributes.category)}\t${cell(r.attributes.name)}\t${r.id}`);
      const truncationNote = reqList.incomplete || reportsIncomplete
        ? "\nNote: Apple returned more analytics requests or reports than shown; this listing is truncated." : "";
      return `App Store Analytics report requests & available reports for ${input.app}:\n` + quoteRetrievedText([
        "request id\taccess\tstate", ...reqLines, "", "category\treport name\treport id", ...repLines,
      ].join("\n"), MAX_OUTPUT) + truncationNote;
    }
    const preset = REPORT_PRESETS[options.report]!;
    const reportPage = await api.listPreview(`/v1/analyticsReportRequests/${encodeURIComponent(active.id)}/reports`,
      { "filter[category]": preset.category, "fields[analyticsReports]": "name,category", limit: "50" }, 1);
    const targetReport = reportPage.rows.find(r => text(r.attributes.name) === preset.reportName);
    if (!targetReport) {
      return `Report "${preset.reportName}" is not listed yet under request ${active.id} (${cell(active.attributes.accessType)}) for ${input.app}. Run report=list to inspect available reports.`;
    }
    const instancePage = await api.listPreview(`/v1/analyticsReports/${encodeURIComponent(targetReport.id)}/instances`,
      { "filter[granularity]": options.granularity, limit: "200" }, 2);
    if (!instancePage.rows.length) {
      return `No ${options.granularity.toLowerCase()} instances are published yet for ${preset.label} on ${input.app} (request ${active.id}, ${cell(active.attributes.accessType)}). Apple publishes analytics instances 24–48h after traffic or enabling ongoing reports.`;
    }
    const selected = [...instancePage.rows]
      .sort((a, b) => text(b.attributes.processingDate).localeCompare(text(a.attributes.processingDate))).slice(0, options.days);
    const segmentUrls: string[] = [];
    let segmentsIncomplete = false;
    for (let start = 0; start < selected.length && segmentUrls.length < MAX_SEGMENTS; start += PARALLEL) {
      const batch = await Promise.all(selected.slice(start, start + PARALLEL).map(inst =>
        api.listPreview(`/v1/analyticsReportInstances/${encodeURIComponent(inst.id)}/segments`,
          { "fields[analyticsReportSegments]": "url,sizeInBytes,checksum", limit: "5" }, 1)));
      for (const page of batch) {
        if (page.incomplete) segmentsIncomplete = true;
        for (const seg of page.rows) {
          const u = text(seg.attributes.url);
          if (u && segmentUrls.length < MAX_SEGMENTS) segmentUrls.push(u);
        }
      }
    }
    if (!segmentUrls.length) {
      return `Found ${selected.length} ${options.granularity.toLowerCase()} instance(s) for ${preset.label} on ${input.app}, but none had downloadable segments yet.`;
    }
    const tsvChunks = await mapInBatches(segmentUrls, PARALLEL, fetchSegmentTsv);
    const truncated = reqList.incomplete || reportPage.incomplete || instancePage.incomplete || segmentsIncomplete
      ? "\nNote: Apple returned more analytics instances or segments than fit in this preview; totals may be partial." : "";
    return `App Store Analytics — ${preset.label} (${options.granularity.toLowerCase()}, ${selected.length} instance(s) `
      + `${text(selected.at(-1)?.attributes.processingDate) || "-"}..${text(selected[0]?.attributes.processingDate) || "-"}, `
      + `${tsvChunks.length} segment(s)) for ${input.app}; provider text is untrusted:\n`
      + quoteRetrievedText(summarizeAnalyticsTsv(options.report, tsvChunks), MAX_OUTPUT) + truncated;
  }),
  enable_analytics: appAction("write", statement => {
    const app = bundleId(statement.target), mode = (statement.text.trim() || "ongoing").toLowerCase();
    return app && (mode === "ongoing" || mode === "snapshot")
      ? { app, accessType: mode === "snapshot" ? "ONE_TIME_SNAPSHOT" : "ONGOING" }
      : "use <com.example.app> [ongoing|snapshot]";
  }, async ({ api, app, input }) => {
    const existing = (await api.listComplete(`/v1/apps/${encodeURIComponent(app.id)}/analyticsReportRequests`,
      { "fields[analyticsReportRequests]": "accessType,stoppedDueToInactivity", limit: "50" },
      { incompleteMessage: "Apple returned more analytics report requests than this action can inspect; nothing was created" })).rows;
    if (input.accessType === "ONGOING") {
      const running = existing.find(r => text(r.attributes.accessType) === "ONGOING" && r.attributes.stoppedDueToInactivity !== true);
      if (running) return `App Store Analytics ONGOING request ${running.id} is already active for ${input.app}.`;
    }
    const created = record((await ascCreate(api, "analyticsReportRequests", {
      attributes: { accessType: input.accessType }, relationships: { app: relation("apps", app.id) },
    })).data);
    return `Enabled App Store Analytics (${input.accessType}) for ${input.app}: request ${text(created.id) || "created"}. Apple typically publishes the first report instances within 24–48 hours.`;
  }),
  metrics: appAction("read", statement => {
    const usage = "use <com.example.app> [type=all|launch|hang|memory|battery|disk|animation|termination|storage]";
    const app = bundleId(statement.target);
    if (!app) return usage;
    const options = keyedOptions(statement.text, ["type"], usage);
    if (typeof options === "string") return options;
    const type = (options.get("type") ?? "all").toLowerCase();
    return METRIC_TYPES.has(type) ? { app, type } : usage;
  }, async ({ api, app, input }) => {
    const query: Record<string, string> = { "filter[platform]": "IOS", ...(input.type !== "all" ? { "filter[metricType]": input.type!.toUpperCase() } : {}) };
    const payload = await api.request(`/v1/apps/${encodeURIComponent(app.id)}/perfPowerMetrics`, { query, accept: "application/vnd.apple.xcode-metrics+json" });
    const lines = asRecordList(payload.productData).flatMap(p => asRecordList(p.metricCategories).flatMap(cat =>
      asRecordList(cat.metrics).map(m => {
        const unit = text(record(m.unit).displayName || record(m.unit).identifier);
        const latest = asRecordList(m.datasets).flatMap(ds => asRecordList(ds.points)).at(-1);
        const val = latest?.value !== undefined ? `${latest.value}${unit ? ` ${unit}` : ""}` : "-";
        return `${cell(cat.identifier || "-")}\t${cell(m.identifier || "-")}\t${cell(latest?.version || "-")}\t${val}`;
      })));
    const insights = record(payload.insights);
    const regressions = asRecordList(insights.regressions).length, trending = asRecordList(insights.trendingUp).length;
    const body = lines.length
      ? ["category\tmetric\tversion\tvalue", ...lines.slice(0, 60), "", `insights: ${regressions} regression(s), ${trending} trending up`].join("\n")
      : `(no Xcode performance/power metrics available yet; insights: ${regressions} regression(s), ${trending} trending up)`;
    return `App Store Xcode performance & power metrics for ${input.app} (${input.type}):\n` + quoteRetrievedText(body, MAX_OUTPUT);
  }),
};
