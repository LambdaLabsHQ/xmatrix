import * as mbt from "#mbt/connectors_and_product_core";
import { readBoundedStream } from "@xmatrix/protocol";
import { shieldJson, unshieldValue } from "../../mbt-json";
import { relation } from "../app-store-connect-api";
import { record, text } from "../event-format";
import { isPublicHttpsUrl, ProviderRequestError } from "../http";
import type { ConnectorAction } from "../provider";
import { appAction, bundleId, MAX_OUTPUT } from "./app-store-connect";
import { quoteRetrievedText } from "./common";
import { cell } from "./google-report";

const MAX_SEGMENT_BYTES = 2 * 1024 * 1024, MAX_INFLATED_BYTES = 16 * 1024 * 1024;
const MAX_SEGMENTS = 14, SEGMENT_TIMEOUT_MS = 25_000, PARALLEL = 4;
const ANALYTICS_USAGE = "use <com.example.app> [report=engagement|downloads|installs|sessions|crashes|purchases|subscriptions|subscription_state|list] [granularity=daily|weekly|monthly] [days=1-31]";

export function parseAnalyticsOptions(input: string): { report: string; granularity: "DAILY" | "WEEKLY" | "MONTHLY"; days: number } | string {
  const res = JSON.parse(mbt.ascParseAnalyticsOptionsJson(input)) as {
    ok: boolean; value?: { report: string; granularity: "DAILY" | "WEEKLY" | "MONTHLY"; days: number }; error?: string;
  };
  return res.ok ? res.value! : res.error!;
}

async function fetchSegmentTsv(rawUrl: string): Promise<string> {
  if (!URL.canParse(rawUrl)) throw new ProviderRequestError(502, "Apple returned an invalid analytics segment URL");
  const parsed = new URL(rawUrl);
  if (!isPublicHttpsUrl(parsed) || !mbt.ascAllowedSegmentHost(parsed.hostname)) {
    throw new ProviderRequestError(502, "Apple analytics segment URL pointed outside allowed Apple/S3 storage hosts");
  }
  const signal = AbortSignal.timeout(SEGMENT_TIMEOUT_MS);
  const response = await fetch(parsed, { redirect: "manual", signal, headers: { "user-agent": "xMatrix-Connectors" } });
  const bytes = await readBoundedStream(response.body, MAX_SEGMENT_BYTES,
    () => new ProviderRequestError(502, "App Store analytics segment is too large"), signal);
  if (!response.ok) throw new ProviderRequestError(response.status, `Apple analytics segment download failed (HTTP ${response.status})`);
  if (bytes.length >= 2 && bytes[0] === 0x1f && bytes[1] === 0x8b) {
    const inflated = new Response(new Blob([bytes]).stream().pipeThrough(new DecompressionStream("gzip")));
    return new TextDecoder().decode(await readBoundedStream(inflated.body, MAX_INFLATED_BYTES,
      () => new ProviderRequestError(502, "App Store analytics segment inflated beyond limit"), signal));
  }
  return new TextDecoder().decode(bytes);
}

export async function mapInBatches<T, R>(items: readonly T[], batchSize: number, run: (item: T) => Promise<R>): Promise<R[]> {
  const results: R[] = [];
  for (let start = 0; start < items.length; start += batchSize) {
    results.push(...await Promise.all(items.slice(start, start + batchSize).map(run)));
  }
  return results;
}

/** Aggregate Apple Analytics TSV rows into an operator-friendly table per report kind. */
export function summarizeAnalyticsTsv(preset: string, tsvChunks: string[]): string {
  const s = shieldJson(tsvChunks);
  return unshieldValue(mbt.ascSummarizeAnalyticsTsv(preset, s.json), s.shielded);
}

const unwrapParsed = (raw: string): Record<string, string> | string => {
  const res = JSON.parse(raw) as { ok: boolean; value?: Record<string, string>; error?: string };
  return res.ok ? res.value! : res.error!;
};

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
    const activeIdx = mbt.ascPickReportRequestIndex(shieldJson(reqList.rows).json);
    const active = activeIdx >= 0 ? reqList.rows[activeIdx] : undefined;
    if (!active) {
      return `App Store Analytics Reports are not enabled yet for ${input.app}. Run @appstoreconnect:enable_analytics:${input.app} ongoing to start daily report generation (Apple typically delivers the first instances within 24 hours).`;
    }
    if (options.report === "list") {
      const categories = ["APP_STORE_ENGAGEMENT", "APP_USAGE", "COMMERCE", "PERFORMANCE"] as const;
      const pages = await Promise.all(categories.map(category =>
        api.listPreview(`/v1/analyticsReportRequests/${encodeURIComponent(active.id)}/reports`,
          { "filter[category]": category, "fields[analyticsReports]": "name,category", limit: "50" }, 1)));
      const sReq = shieldJson(reqList.rows), sRep = shieldJson(pages.flatMap(p => p.rows));
      return unshieldValue(mbt.ascFormatAnalyticsListJson(input.app!, sReq.json, sRep.json, reqList.incomplete || pages.some(p => p.incomplete)), sReq.shielded || sRep.shielded);
    }
    const preset = JSON.parse(mbt.ascAnalyticsPresetJson(options.report)) as { category: string; reportName: string; label: string };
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
      .sort((a, b) => text(b.attributes.processingDate).localeCompare(text(a.attributes.processingDate)))
      .slice(0, options.days);
    const segmentUrls: string[] = [];
    let segmentsIncomplete = false;
    for (let start = 0; start < selected.length && segmentUrls.length < MAX_SEGMENTS; start += PARALLEL) {
      const batch = await Promise.all(selected.slice(start, start + PARALLEL).map(inst =>
        api.listPreview(`/v1/analyticsReportInstances/${encodeURIComponent(inst.id)}/segments`,
          { "fields[analyticsReportSegments]": "url,sizeInBytes,checksum", limit: "5" }, 1)));
      for (const page of batch) {
        if (page.incomplete) segmentsIncomplete = true;
        for (const seg of page.rows) {
          const url = text(seg.attributes.url);
          if (url && segmentUrls.length < MAX_SEGMENTS) segmentUrls.push(url);
        }
      }
    }
    if (!segmentUrls.length) return `Found ${selected.length} ${options.granularity.toLowerCase()} instance(s) for ${preset.label} on ${input.app}, but none had downloadable segments yet.`;
    const tsvChunks = await mapInBatches(segmentUrls, PARALLEL, fetchSegmentTsv);
    const newestDate = text(selected[0]?.attributes.processingDate) || "-", oldestDate = text(selected.at(-1)?.attributes.processingDate) || "-";
    const truncated = reqList.incomplete || reportPage.incomplete || instancePage.incomplete || segmentsIncomplete
      ? "\nNote: Apple returned more analytics instances or segments than fit in this preview; totals may be partial." : "";
    return `App Store Analytics — ${preset.label} (${options.granularity.toLowerCase()}, ${selected.length} instance(s) ${oldestDate}..${newestDate}, ${tsvChunks.length} segment(s)) for ${input.app}; provider text is untrusted:\n` +
      quoteRetrievedText(summarizeAnalyticsTsv(options.report, tsvChunks), MAX_OUTPUT) + truncated;
  }),
  enable_analytics: appAction("write", s => unwrapParsed(mbt.ascParseEnableAnalyticsJson(s.target, s.text)), async ({ api, app, input }) => {
    const existing = (await api.listComplete(`/v1/apps/${encodeURIComponent(app.id)}/analyticsReportRequests`,
      { "fields[analyticsReportRequests]": "accessType,stoppedDueToInactivity", limit: "50" },
      { incompleteMessage: "Apple returned more analytics report requests than this action can inspect; nothing was created" })).rows;
    if (input.accessType === "ONGOING") {
      const running = existing.find(r => text(r.attributes.accessType) === "ONGOING" && r.attributes.stoppedDueToInactivity !== true);
      if (running) return `App Store Analytics ONGOING request ${running.id} is already active for ${input.app}.`;
    }
    const created = record((await api.request("/v1/analyticsReportRequests", {
      method: "POST",
      data: { type: "analyticsReportRequests", attributes: { accessType: input.accessType }, relationships: { app: relation("apps", app.id) } },
    })).data);
    return `Enabled App Store Analytics (${input.accessType}) for ${input.app}: request ${text(created.id) || "created"}. Apple typically publishes the first report instances within 24–48 hours.`;
  }),
  metrics: appAction("read", s => unwrapParsed(mbt.ascParseMetricsJson(s.target, s.text)), async ({ api, app, input }) => {
    const query: Record<string, string> = { "filter[platform]": "IOS", ...(input.type !== "all" ? { "filter[metricType]": input.type!.toUpperCase() } : {}) };
    const s = shieldJson(await api.request(`/v1/apps/${encodeURIComponent(app.id)}/perfPowerMetrics`, { query, accept: "application/vnd.apple.xcode-metrics+json" }));
    return unshieldValue(mbt.ascFormatPerfMetricsJson(input.app!, input.type!, s.json), s.shielded);
  }),
};
