import * as mbt from "#mbt/connectors_and_product_core";
import { shieldJson, shieldText, unshieldValue } from "../../mbt-json";
import type { ConnectorAction } from "../provider";
import { createDeclarativeGatewayActions } from "../gateway";
import { describeGoogleError } from "../google-provider-error";
import { providerJson, ProviderRequestError, providerUrl } from "../http";
import { googleHeaders } from "./google-headers";

const ADMIN = "https://analyticsadmin.googleapis.com/v1beta";
const DATA = "https://analyticsdata.googleapis.com/v1beta";
const PROPERTY_ID = { property: /^\d{1,20}$/u };
const SERVICE = "Google Analytics";

/** `123456789` or `properties/123456789`, normalised to the API resource name. */
export function analyticsProperty(target: string): string | undefined {
  return mbt.gaParseProperty(target) || undefined;
}

export interface AnalyticsReportOptions { dimensions: string[]; startDate: string; endDate: string; limit: number; channel?: string; metrics?: string[] }

/** `by=date,page days=28 limit=50 channel=organic metrics=app`; every key is optional. Dates are whole UTC days ending today. */
export function analyticsReportOptions(input: string, now = Date.now()): AnalyticsReportOptions | string {
  const s = shieldText(input);
  const res = unshieldValue(JSON.parse(mbt.gaParseReportOptionsJson(s.text, now)) as { ok: boolean; value?: AnalyticsReportOptions; error?: string }, s.shielded);
  return res.ok ? res.value! : res.error!;
}

/** The runReport body: one date range, one metric set, newest dates first or the largest first metric first. */
export function analyticsReportBody(options: AnalyticsReportOptions): Record<string, unknown> {
  return JSON.parse(mbt.gaBuildReportBodyJson(JSON.stringify(options))) as Record<string, unknown>;
}

const GA_GATEWAY = createDeclarativeGatewayActions({
  providerId: "googleanalytics",
  providerName: SERVICE,
  requires: ["oauthToken"],
  resolveUrl: (_credentials, path) => providerUrl(mbt.gaIsDataPath(path) ? "https://analyticsdata.googleapis.com" : "https://analyticsadmin.googleapis.com", path),
  headers: credentials => googleHeaders(credentials, SERVICE),
  describeError: describeGoogleError,
  recipes: [
    "Read-only (`analytics.readonly` scope). Admin routes go to `analyticsadmin.googleapis.com`; `/metadata`, `:runReport`, `:runRealtimeReport`, `:runPivotReport`, `:batchRunReports` and `:checkCompatibility` go to `analyticsdata.googleapis.com`.",
    "Use `GET:/v1beta/properties/<id>/metadata select=metrics[].apiName` to inspect live available Data API metrics and custom dimensions/metrics on a property.",
    "Linked Search Console organic metrics (`metrics=search` or `organicGoogleSearch*`) require a Search Console link created in the GA4 Admin UI (Admin API has no `searchConsoleLinks` endpoint) and work by `landingPagePlusQueryString`, `country` or `deviceCategory` (joinable with `sessions`/`engagedSessions`/`engagementRate`/`keyEvents` via `POST:runReport`); for Search queries or Search Generative AI metrics (AI Overviews / AI Mode), use `@googlesearchconsole:query:<property>` (with `scope=generativeAi`).",
  ],
  routes: [
    { method: "GET", pattern: "/v1beta/accountSummaries", effect: "read", summary: "List GA4 account and property summaries" },
    { method: "GET", pattern: "/v1beta/properties/{property}", effect: "read", params: PROPERTY_ID, summary: "Read GA4 property settings" },
    { method: "GET", pattern: "/v1beta/properties/{property}/dataStreams", effect: "read", params: PROPERTY_ID, summary: "List web/iOS/Android data streams" },
    { method: "GET", pattern: "/v1beta/properties/{property}/keyEvents", effect: "read", params: PROPERTY_ID, summary: "List configured key events (conversions)" },
    { method: "GET", pattern: "/v1beta/properties/{property}/googleAdsLinks", effect: "read", params: PROPERTY_ID, summary: "List linked Google Ads accounts" },
    { method: "GET", pattern: "/v1beta/properties/{property}/firebaseLinks", effect: "read", params: PROPERTY_ID, summary: "List linked Firebase projects" },
    { method: "GET", pattern: "/v1beta/properties/{property}/customDimensions", effect: "read", params: PROPERTY_ID, summary: "List property custom dimensions" },
    { method: "GET", pattern: "/v1beta/properties/{property}/customMetrics", effect: "read", params: PROPERTY_ID, summary: "List property custom metrics" },
    { method: "GET", pattern: "/v1beta/properties/{property}/metadata", effect: "read", params: PROPERTY_ID, summary: "Read live Data API dimensions and metrics (`GET:/v1beta/properties/12345/metadata`)" },
    { method: "POST", pattern: "/v1beta/properties/{property}:runReport", effect: "read", params: PROPERTY_ID, summary: "Run custom GA4 report (`POST:/v1beta/properties/12345:runReport`)" },
    { method: "POST", pattern: "/v1beta/properties/{property}:runRealtimeReport", effect: "read", params: PROPERTY_ID, summary: "Run realtime GA4 report (`POST:/v1beta/properties/12345:runRealtimeReport`)" },
    { method: "POST", pattern: "/v1beta/properties/{property}:runPivotReport", effect: "read", params: PROPERTY_ID, summary: "Run pivot GA4 report (`POST:/v1beta/properties/12345:runPivotReport`)" },
    { method: "POST", pattern: "/v1beta/properties/{property}:batchRunReports", effect: "read", params: PROPERTY_ID, summary: "Run multiple GA4 reports in one call (`POST:/v1beta/properties/12345:batchRunReports`)" },
    { method: "POST", pattern: "/v1beta/properties/{property}:checkCompatibility", effect: "read", params: PROPERTY_ID, summary: "Check dimension and metric compatibility (`POST:/v1beta/properties/12345:checkCompatibility`)" },
  ],
});

export const GOOGLE_ANALYTICS_ACTIONS: Record<string, ConnectorAction> = {
  ...GA_GATEWAY,
  list_properties: {
    effect: "read", requires: ["oauthToken"],
    parse: statement => statement.target === "*" && !statement.text.trim() ? {} : "use @googleanalytics:list_properties:*",
    async execute({ credentials }) {
      const s = shieldJson(await providerJson(`${ADMIN}/accountSummaries?pageSize=200`, { describeError: describeGoogleError, headers: googleHeaders(credentials, SERVICE) }));
      const res = unshieldValue(JSON.parse(mbt.gaFormatPropertiesJson(s.json)) as { ok: boolean; summary?: string; status?: number; error?: string }, s.shielded);
      if (!res.ok) throw new ProviderRequestError(res.status ?? 502, res.error ?? "Google did not return a Google Analytics account list");
      return { summary: res.summary! };
    },
  },
  report: {
    effect: "read", requires: ["oauthToken"],
    parse(statement) {
      const property = analyticsProperty(statement.target);
      if (!property) return "name a property: 123456789";
      const options = analyticsReportOptions(statement.text);
      return typeof options === "string" ? options : { property, options: JSON.stringify(options) };
    },
    async execute({ credentials }, input) {
      const options = JSON.parse(input.options!) as AnalyticsReportOptions;
      const s = shieldJson(await providerJson(`${DATA}/${input.property}:runReport`, {
        method: "POST", describeError: describeGoogleError, headers: googleHeaders(credentials, SERVICE), json: analyticsReportBody(options),
      }));
      const res = unshieldValue(JSON.parse(mbt.gaFormatReportJson(input.property!, input.options!, s.json)) as {
        ok: boolean; summary?: string; status?: number; error?: string;
      }, s.shielded);
      if (!res.ok) throw new ProviderRequestError(res.status ?? 502, res.error ?? "Google did not return a Google Analytics report");
      return { summary: res.summary! };
    },
  },
};

/** Confirm the grant with a real read; the property list is not stored. */
export async function verifyGoogleAnalytics(credentials: Readonly<Record<string, string>>): Promise<void> {
  const result = await providerJson(`${ADMIN}/accountSummaries?pageSize=1`, { describeError: describeGoogleError, headers: googleHeaders(credentials, SERVICE) });
  if (result.accountSummaries !== undefined && !Array.isArray(result.accountSummaries)) {
    throw new ProviderRequestError(502, "Google did not confirm Google Analytics access");
  }
}
