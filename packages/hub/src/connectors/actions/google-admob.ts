import { accountDays, cell as text, keyedOptions, mappedChoices } from "./google-report";
import { googleHeaders } from "./google-headers";
import { quoteRetrievedText } from "./common";
import { createDeclarativeGatewayActions } from "../gateway";
import { providerJson, ProviderRequestError, providerUrl } from "../http";
import type { ConnectorAction } from "../provider";
import { record } from "../command-support";

/*
 * Google AdMob API v1 / v1beta (read-only). Uses a dedicated OAuth grant on
 * the company Google client holding only `admob.readonly`. AdMob's v1beta write
 * endpoints (creating apps, ad units or mediation groups) require limited-access
 * allowlisting and are intentionally excluded.
 */

const API = "https://admob.googleapis.com/v1";
const SERVICE = "Google AdMob";
const ACCOUNT = /^(?:accounts\/)?(pub-\d{6,24})$/u;
const PUB_ID = { account: /^pub-\d{6,24}$/u };
const AD_UNIT_SEGMENT = { account: /^pub-\d{6,24}$/u, adUnit: /^[A-Za-z0-9_-]{1,64}$/u };
const AD_SOURCE_SEGMENT = { account: /^pub-\d{6,24}$/u, adSource: /^[A-Za-z0-9_-]{1,64}$/u };
const APP_ID = /^ca-app-pub-\d{6,24}~\d{6,20}$/u;

const TIME_DIMENSIONS = new Set(["DATE", "MONTH", "WEEK"]);
const COMMON_DIMENSIONS: Record<string, string> = {
  date: "DATE", month: "MONTH", week: "WEEK",
  app: "APP", ad_unit: "AD_UNIT", format: "FORMAT",
  platform: "PLATFORM", country: "COUNTRY",
  os_version: "MOBILE_OS_VERSION", sdk_version: "GMA_SDK_VERSION",
  app_version: "APP_VERSION_NAME", serving_restriction: "SERVING_RESTRICTION",
};
const NETWORK_DIMENSIONS: Record<string, string> = {
  ...COMMON_DIMENSIONS,
  ad_type: "AD_TYPE",
};
const MEDIATION_DIMENSIONS: Record<string, string> = {
  ...COMMON_DIMENSIONS,
  ad_source: "AD_SOURCE",
  ad_source_instance: "AD_SOURCE_INSTANCE",
  mediation_group: "MEDIATION_GROUP",
};
const NETWORK_METRICS = [
  "ESTIMATED_EARNINGS", "IMPRESSIONS", "CLICKS", "IMPRESSION_CTR",
  "IMPRESSION_RPM", "AD_REQUESTS", "MATCHED_REQUESTS", "MATCH_RATE", "SHOW_RATE",
] as const;
const AD_TYPE_INCOMPATIBLE_METRICS = new Set(["AD_REQUESTS", "MATCH_RATE", "IMPRESSION_RPM"]);
const MEDIATION_METRICS = [
  "ESTIMATED_EARNINGS", "IMPRESSIONS", "CLICKS", "IMPRESSION_CTR",
  "OBSERVED_ECPM", "AD_REQUESTS", "MATCHED_REQUESTS", "MATCH_RATE",
] as const;
const CURRENCY_METRICS = new Set(["ESTIMATED_EARNINGS", "IMPRESSION_RPM", "OBSERVED_ECPM"]);
const PLATFORMS: Record<string, string> = { android: "Android", ios: "iOS" };

const MAX_ROWS = 250;
const MAX_DAYS = 1_095;

export type AdmobReportType = "network" | "mediation";

export interface AdmobReportOptions {
  type: AdmobReportType;
  dimensions: string[];
  days: number;
  limit: number;
  app?: string;
  platform?: string;
  includeToday: boolean;
}

/** `pub-1234567890` or `accounts/pub-1234567890`, normalised to the API resource name. */
export function admobAccount(target: string): string | undefined {
  const match = target.match(ACCOUNT);
  return match ? `accounts/${match[1]}` : undefined;
}

/** External AdMob app ID (`ca-app-pub-1234567890~0123456789`). */
export function admobAppId(value: string): string | undefined {
  return APP_ID.test(value) ? value : undefined;
}

export function admobReportOptions(input: string): AdmobReportOptions | string {
  const words = input.trim().split(/\s+/u).filter(Boolean);
  const includeToday = words.includes("include_today");
  if (words.filter(word => word === "include_today").length > 1) return "include_today is given at most once";
  const options = keyedOptions(
    words.filter(word => word !== "include_today").join(" "),
    ["type", "by", "days", "limit", "app", "platform"],
    "use [type=network|mediation] [by=date,app,…|none] [days=1-1095] [limit=1-250] [app=ca-app-pub-…~…] [platform=android|ios] [include_today]",
  );
  if (typeof options === "string") return options;
  const rawType = (options.get("type") ?? "network").toLowerCase();
  if (rawType !== "network" && rawType !== "mediation") return "type is network or mediation";
  const type: AdmobReportType = rawType;
  const dimensionMap = type === "mediation" ? MEDIATION_DIMENSIONS : NETWORK_DIMENSIONS;
  const by = options.get("by") ?? "date";
  const dimensions = mappedChoices(by === "none" ? [] : by.split(","), dimensionMap, 3);
  if (!dimensions) return `by is none or up to three of ${Object.keys(dimensionMap).join(", ")}`;
  if (dimensions.filter(dim => TIME_DIMENSIONS.has(dim)).length > 1) {
    return "specify at most one time dimension (date, month or week)";
  }
  const days = Number(options.get("days") ?? "7");
  const limit = Number(options.get("limit") ?? "50");
  if (!Number.isSafeInteger(days) || days < 1 || days > MAX_DAYS) return `days is a whole number from 1 to ${MAX_DAYS}`;
  if (!Number.isSafeInteger(limit) || limit < 1 || limit > MAX_ROWS) return `limit is a whole number from 1 to ${MAX_ROWS}`;
  const app = options.get("app");
  if (app !== undefined && !admobAppId(app)) return "app is an AdMob app ID such as ca-app-pub-1234567890~0123456789";
  const rawPlatform = options.get("platform")?.toLowerCase();
  const platform = rawPlatform !== undefined ? PLATFORMS[rawPlatform] : undefined;
  if (rawPlatform !== undefined && !platform) return "platform is android or ios";
  return {
    type,
    dimensions,
    days,
    limit,
    includeToday,
    ...(app ? { app } : {}),
    ...(platform ? { platform } : {}),
  };
}

function splitDate(day: string): { year: number; month: number; day: number } {
  const [year, month, date] = day.split("-").map(Number);
  return { year: year!, month: month!, day: date! };
}

export function admobReportMetrics(options: AdmobReportOptions): string[] {
  if (options.type === "mediation") return [...MEDIATION_METRICS];
  if (options.dimensions.includes("AD_TYPE")) {
    return NETWORK_METRICS.filter(metric => !AD_TYPE_INCOMPATIBLE_METRICS.has(metric));
  }
  return [...NETWORK_METRICS];
}

export function admobReportBody(
  options: AdmobReportOptions,
  range: { start: string; end: string },
  timeZone: string,
): Record<string, unknown> {
  const metrics = admobReportMetrics(options);
  const dimensionFilters: Record<string, unknown>[] = [];
  if (options.app) {
    dimensionFilters.push({ dimension: "APP", matchesAny: { values: [options.app] } });
  }
  if (options.platform) {
    dimensionFilters.push({ dimension: "PLATFORM", matchesAny: { values: [options.platform] } });
  }
  const firstDimension = options.dimensions[0];
  const sortConditions = firstDimension && TIME_DIMENSIONS.has(firstDimension)
    ? [{ dimension: firstDimension, order: "DESCENDING" }]
    : [{ metric: "ESTIMATED_EARNINGS", order: "DESCENDING" }];
  return {
    reportSpec: {
      dateRange: { startDate: splitDate(range.start), endDate: splitDate(range.end) },
      ...(options.dimensions.length ? { dimensions: options.dimensions } : {}),
      metrics,
      ...(dimensionFilters.length ? { dimensionFilters } : {}),
      sortConditions,
      maxReportRows: options.limit,
      timeZone,
    },
  };
}

/** Exact conversion of AdMob integer micros (millionths of currency unit) to a decimal string. */
export function formatMicros(raw: string): string {
  if (!/^-?\d+$/u.test(raw)) return text(raw);
  const micros = BigInt(raw);
  const negative = micros < 0n;
  const abs = negative ? -micros : micros;
  const whole = abs / 1_000_000n;
  const frac = (abs % 1_000_000n).toString().padStart(6, "0").replace(/0+$/u, "");
  return `${negative ? "-" : ""}${whole}.${frac.padEnd(2, "0")}`;
}

function formatMetricCell(entry: unknown): string {
  const metric = record(entry);
  if (metric.microsValue !== undefined) return formatMicros(String(metric.microsValue));
  if (metric.integerValue !== undefined) return text(metric.integerValue);
  if (typeof metric.doubleValue === "number" && Number.isFinite(metric.doubleValue)) {
    return Number.isInteger(metric.doubleValue)
      ? String(metric.doubleValue)
      : metric.doubleValue.toFixed(4).replace(/0+$/u, "").replace(/\.$/u, "");
  }
  return "";
}

function formatDimensionCell(dimension: string, entry: unknown): string {
  const cell = record(entry);
  const value = text(cell.value);
  const label = text(cell.displayLabel);
  if ((dimension === "DATE" || dimension === "WEEK") && /^\d{8}$/u.test(value)) {
    return `${value.slice(0, 4)}-${value.slice(4, 6)}-${value.slice(6)}`;
  }
  if (dimension === "MONTH" && /^\d{6}$/u.test(value)) {
    return `${value.slice(0, 4)}-${value.slice(4)}`;
  }
  if (label && value && label !== value) return `${label} (${value})`;
  return label || value;
}

function get(url: string, credentials: Readonly<Record<string, string>>): Promise<Record<string, unknown>> {
  return providerJson(url, { headers: googleHeaders(credentials, SERVICE) });
}

function post(url: string, credentials: Readonly<Record<string, string>>, json: unknown): Promise<Record<string, unknown>> {
  return providerJson(url, { method: "POST", headers: googleHeaders(credentials, SERVICE), json });
}

const ADMOB_GATEWAY = createDeclarativeGatewayActions({
  providerId: "googleadmob",
  providerName: SERVICE,
  requires: ["oauthToken"],
  resolveUrl: (_credentials, path) => providerUrl("https://admob.googleapis.com", path),
  headers: credentials => googleHeaders(credentials, SERVICE),
  recipes: [
    "All routes are read-only (`admob.readonly` scope). Example: `@googleadmob:api_read:/v1/accounts/pub-1234567890/apps select=apps[].{appId,platform,appApprovalState}`.",
    "Use `@googleadmob:report:<pub-…>` for timezone-aligned earnings tables with micros converted to currency units, or `POST:/v1/accounts/{account}/networkReport:generate` / `mediationReport:generate` for custom specs.",
    "Report endpoints return a JSON array of `{header}`, `{row}` and `{footer}` elements; use `select=[].row` to project rows.",
  ],
  routes: [
    { method: "GET", pattern: "/v1/accounts", effect: "read", summary: "List AdMob publisher accounts" },
    { method: "GET", pattern: "/v1/accounts/{account}", effect: "read", params: PUB_ID, summary: "Read one AdMob publisher account (time zone & currency)" },
    { method: "GET", pattern: "/v1/accounts/{account}/apps", effect: "read", params: PUB_ID, summary: "List apps in an AdMob account" },
    { method: "GET", pattern: "/v1/accounts/{account}/adUnits", effect: "read", params: PUB_ID, summary: "List ad units in an AdMob account" },
    { method: "POST", pattern: "/v1/accounts/{account}/networkReport:generate", effect: "read", params: PUB_ID, summary: "Generate custom AdMob Network report" },
    { method: "POST", pattern: "/v1/accounts/{account}/mediationReport:generate", effect: "read", params: PUB_ID, summary: "Generate custom AdMob Mediation report" },
    { method: "GET", pattern: "/v1beta/accounts", effect: "read", summary: "List AdMob publisher accounts (v1beta)" },
    { method: "GET", pattern: "/v1beta/accounts/{account}", effect: "read", params: PUB_ID, summary: "Read one AdMob publisher account (v1beta)" },
    { method: "GET", pattern: "/v1beta/accounts/{account}/apps", effect: "read", params: PUB_ID, summary: "List apps in an AdMob account (v1beta)" },
    { method: "GET", pattern: "/v1beta/accounts/{account}/adUnits", effect: "read", params: PUB_ID, summary: "List ad units in an AdMob account (v1beta)" },
    { method: "GET", pattern: "/v1beta/accounts/{account}/adUnits/{adUnit}/adUnitMappings", effect: "read", params: AD_UNIT_SEGMENT, summary: "List mediation ad unit mappings (v1beta)" },
    { method: "GET", pattern: "/v1beta/accounts/{account}/mediationGroups", effect: "read", params: PUB_ID, summary: "List mediation groups (v1beta)" },
    { method: "GET", pattern: "/v1beta/accounts/{account}/adSources", effect: "read", params: PUB_ID, summary: "List ad sources (v1beta)" },
    { method: "GET", pattern: "/v1beta/accounts/{account}/adSources/{adSource}/adapters", effect: "read", params: AD_SOURCE_SEGMENT, summary: "List adapters for an ad source (v1beta)" },
    { method: "POST", pattern: "/v1beta/accounts/{account}/networkReport:generate", effect: "read", params: PUB_ID, summary: "Generate custom AdMob Network report (v1beta)" },
    { method: "POST", pattern: "/v1beta/accounts/{account}/mediationReport:generate", effect: "read", params: PUB_ID, summary: "Generate custom AdMob Mediation report (v1beta)" },
    { method: "POST", pattern: "/v1beta/accounts/{account}/campaignReport:generate", effect: "read", params: PUB_ID, summary: "Generate custom AdMob Campaign report (v1beta)" },
  ],
});

export const GOOGLE_ADMOB_ACTIONS: Record<string, ConnectorAction> = {
  ...ADMOB_GATEWAY,
  list_accounts: {
    effect: "read", requires: ["oauthToken"],
    parse: statement => statement.target === "*" && !statement.text.trim() ? {} : "use @googleadmob:list_accounts:*",
    async execute({ credentials }) {
      const result = await get(`${API}/accounts?pageSize=${MAX_ROWS}`, credentials);
      if (result.account !== undefined && !Array.isArray(result.account)) {
        throw new ProviderRequestError(502, "Google did not return an AdMob account list");
      }
      const accounts = ((result.account as unknown[] | undefined) ?? []).slice(0, MAX_ROWS);
      const lines = accounts.map(value => {
        const account = record(value);
        return [
          text(account.name),
          text(account.publisherId),
          text(account.reportingTimeZone),
          text(account.currencyCode),
        ].join("\t");
      });
      return {
        summary: "AdMob accounts (name, publisher id, reporting time zone, currency):\n" +
          quoteRetrievedText(lines.join("\n") || "(no AdMob accounts for the connected Google account)"),
      };
    },
  },
  list_apps: {
    effect: "read", requires: ["oauthToken"],
    parse(statement) {
      const account = admobAccount(statement.target);
      if (!account) return "name an account: pub-1234567890123456";
      return statement.text.trim() ? "use @googleadmob:list_apps:<pub-…>" : { account };
    },
    async execute({ credentials }, input) {
      const result = await get(`${API}/${input.account}/apps?pageSize=${MAX_ROWS}`, credentials);
      if (result.apps !== undefined && !Array.isArray(result.apps)) {
        throw new ProviderRequestError(502, "Google did not return an AdMob app list");
      }
      const apps = ((result.apps as unknown[] | undefined) ?? []).slice(0, MAX_ROWS);
      const lines = apps.map(value => {
        const app = record(value);
        const linked = record(app.linkedAppInfo);
        const manual = record(app.manualAppInfo);
        const displayName = text(linked.displayName) || text(manual.displayName);
        return [
          text(app.appId),
          text(app.platform),
          displayName,
          text(linked.appStoreId),
          text(app.appApprovalState),
        ].join("\t");
      });
      return {
        summary: `AdMob apps for ${input.account} (app id, platform, display name, store id, approval state):\n` +
          quoteRetrievedText(lines.join("\n") || "(no AdMob apps for this account)"),
      };
    },
  },
  list_adunits: {
    effect: "read", requires: ["oauthToken"],
    parse(statement) {
      const account = admobAccount(statement.target);
      if (!account) return "name an account: pub-1234567890123456";
      const options = keyedOptions(statement.text, ["app"], "use @googleadmob:list_adunits:<pub-…> [app=ca-app-pub-…~…]");
      if (typeof options === "string") return options;
      const app = options.get("app");
      if (app !== undefined && !admobAppId(app)) return "app is an AdMob app ID such as ca-app-pub-1234567890~0123456789";
      return { account, ...(app ? { app } : {}) };
    },
    async execute({ credentials }, input) {
      const result = await get(`${API}/${input.account}/adUnits?pageSize=${MAX_ROWS}`, credentials);
      if (result.adUnits !== undefined && !Array.isArray(result.adUnits)) {
        throw new ProviderRequestError(502, "Google did not return an AdMob ad unit list");
      }
      const all = (result.adUnits as unknown[] | undefined) ?? [];
      const filtered = (input.app ? all.filter(item => record(item).appId === input.app) : all).slice(0, MAX_ROWS);
      const lines = filtered.map(value => {
        const unit = record(value);
        const adTypes = Array.isArray(unit.adTypes) ? unit.adTypes.map(item => text(item)).filter(Boolean).join(",") : "";
        return [
          text(unit.adUnitId),
          text(unit.displayName),
          text(unit.adFormat),
          text(unit.appId),
          adTypes,
        ].join("\t");
      });
      return {
        summary: `AdMob ad units for ${input.account}${input.app ? ` (app ${input.app})` : ""} (ad unit id, display name, format, app id, ad types):\n` +
          quoteRetrievedText(lines.join("\n") || "(no matching AdMob ad units)"),
      };
    },
  },
  report: {
    effect: "read", requires: ["oauthToken"],
    parse(statement) {
      const account = admobAccount(statement.target);
      if (!account) return "name an account: pub-1234567890123456";
      const options = admobReportOptions(statement.text);
      return typeof options === "string" ? options : { account, options: JSON.stringify(options) };
    },
    async execute({ credentials }, input) {
      const options = JSON.parse(input.options!) as AdmobReportOptions;
      const accountInfo = await get(`${API}/${input.account}`, credentials);
      const timeZone = typeof accountInfo.reportingTimeZone === "string" ? accountInfo.reportingTimeZone : "";
      let range: { start: string; end: string };
      try {
        if (!timeZone) throw new Error("missing");
        range = accountDays(timeZone, options.days, options.includeToday);
      } catch {
        throw new ProviderRequestError(502, "Google did not return the AdMob account reporting time zone");
      }
      const endpoint = options.type === "mediation" ? "mediationReport:generate" : "networkReport:generate";
      const raw = await post(`${API}/${input.account}/${endpoint}`, credentials, admobReportBody(options, range, timeZone));
      if (!Array.isArray(raw.items)) {
        throw new ProviderRequestError(502, "Google did not return an AdMob report");
      }
      const chunks = raw.items as unknown[];
      let headerObj: Record<string, unknown> = {};
      let footerObj: Record<string, unknown> = {};
      const rowObjs: Record<string, unknown>[] = [];
      for (const chunk of chunks) {
        const entry = record(chunk);
        if (entry.header && typeof entry.header === "object") headerObj = record(entry.header);
        if (entry.row && typeof entry.row === "object") rowObjs.push(record(entry.row));
        if (entry.footer && typeof entry.footer === "object") footerObj = record(entry.footer);
      }
      const currency = text(record(headerObj.localizationSettings).currencyCode) || text(accountInfo.currencyCode);
      const metrics = admobReportMetrics(options);
      // AdMob automatically includes APP whenever AD_UNIT is requested.
      const dimensions = [...options.dimensions];
      if (dimensions.includes("AD_UNIT") && !dimensions.includes("APP") &&
          rowObjs.some(row => record(row.dimensionValues).APP !== undefined)) {
        dimensions.push("APP");
      }
      const headers = [
        ...dimensions,
        ...metrics.map(metric => currency && CURRENCY_METRICS.has(metric) ? `${metric} (${currency})` : metric),
      ];
      const rows = rowObjs.slice(0, MAX_ROWS).map(row => {
        const dimValues = record(row.dimensionValues);
        const metricValues = record(row.metricValues);
        return [
          ...dimensions.map(dim => formatDimensionCell(dim, dimValues[dim])),
          ...metrics.map(metric => formatMetricCell(metricValues[metric])),
        ].join("\t");
      });
      const warnings = Array.isArray(footerObj.warnings)
        ? (footerObj.warnings as unknown[]).map(item => text(record(item).description || record(item).type)).filter(Boolean)
        : [];
      const matchingRowCount = Number(footerObj.matchingRowCount);
      const filterNotes = [
        ...(options.app ? [`app=${options.app}`] : []),
        ...(options.platform ? [`platform=${options.platform}`] : []),
      ];
      const notes = [
        ...(options.includeToday ? ["today's figures are estimates and keep changing"] : []),
        ...(options.type === "network" && options.dimensions.includes("AD_TYPE")
          ? ["AD_TYPE omits AD_REQUESTS, MATCH_RATE and IMPRESSION_RPM"] : []),
        ...(Number.isSafeInteger(matchingRowCount) && matchingRowCount > rows.length
          ? [`showing ${rows.length} of ${matchingRowCount} matching rows`] : []),
        ...warnings,
      ];
      const lines = [headers.join("\t"), ...rows];
      return {
        summary: `AdMob ${options.type} report for ${input.account}${filterNotes.length ? ` (${filterNotes.join(", ")})` : ""}, ` +
          `${range.start} to ${range.end} in the account reporting time zone (${text(timeZone)}` +
          `${notes.length ? `; ${notes.join("; ")}` : ""}).\n` +
          quoteRetrievedText(rows.length ? lines.join("\n") : "(no data for this range)"),
      };
    },
  },
};

/** Confirm the grant with a real read; the account list is not stored. */
export async function verifyGoogleAdmob(credentials: Readonly<Record<string, string>>): Promise<void> {
  const result = await get(`${API}/accounts?pageSize=1`, credentials);
  if (result.account !== undefined && !Array.isArray(result.account)) {
    throw new ProviderRequestError(502, "Google did not confirm AdMob access");
  }
}
