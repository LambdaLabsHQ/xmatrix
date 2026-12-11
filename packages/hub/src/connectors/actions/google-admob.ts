/*
 * Google AdMob API v1 / v1beta (read-only). Uses a dedicated OAuth grant on
 * the company Google client holding only `admob.readonly`. AdMob's v1beta write
 * endpoints (creating apps, ad units or mediation groups) require limited-access
 * allowlisting and are intentionally excluded.
 */

import {
  accountDays,
  cell as text,
  keyedOptions,
  mappedChoices,
  parseIsoCalendarDate,
  PUB_ACCOUNT_PARAM,
  publisherAccount,
  reportWindowLimits,
} from "./google-report";
import { googleHeaders } from "./google-headers";
import { createDeclarativeGatewayActions } from "../gateway";
import { quoteRetrievedText } from "./common";
import { record } from "../command-support";
import { providerJson, ProviderRequestError, providerUrl } from "../http";
import type { ConnectorAction } from "../provider";

export { publisherAccount as admobAccount };

const ADMOB_API = "https://admob.googleapis.com/v1";
const ADMOB_SERVICE = "Google AdMob";
const AD_UNIT_SEGMENT = { ...PUB_ACCOUNT_PARAM, adUnit: /^[A-Za-z0-9_-]{1,64}$/u };
const AD_SOURCE_SEGMENT = { ...PUB_ACCOUNT_PARAM, adSource: /^[A-Za-z0-9_-]{1,64}$/u };
const APP_ID = /^ca-app-pub-\d{6,24}~\d{6,20}$/u;
const AD_UNIT_ID = /^ca-app-pub-\d{6,24}\/\d{6,20}$/u;

const TIME_DIMENSIONS = new Set(["DATE", "MONTH", "WEEK"]);
const COMMON_DIMENSIONS: Record<string, string> = {
  date: "DATE", month: "MONTH", week: "WEEK",
  app: "APP", ad_unit: "AD_UNIT", format: "FORMAT",
  platform: "PLATFORM", country: "COUNTRY",
  os_version: "MOBILE_OS_VERSION", sdk_version: "GMA_SDK_VERSION",
  app_version: "APP_VERSION_NAME", serving_restriction: "SERVING_RESTRICTION",
};
const NETWORK_DIMENSIONS: Record<string, string> = { ...COMMON_DIMENSIONS, ad_type: "AD_TYPE" };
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
const DAY_MS = 86_400_000;

export type AdmobReportType = "network" | "mediation";

export interface AdmobReportOptions {
  type: AdmobReportType;
  dimensions: string[];
  days: number;
  limit: number;
  start?: string;
  end?: string;
  app?: string;
  adUnit?: string;
  platform?: string;
  includeToday: boolean;
}

/** External AdMob app ID (`ca-app-pub-1234567890~0123456789`). */
export function admobAppId(value: string): string | undefined {
  return APP_ID.test(value) ? value : undefined;
}

/** External AdMob ad unit ID (`ca-app-pub-1234567890/0123456789`). */
export function admobAdUnitId(value: string): string | undefined {
  return AD_UNIT_ID.test(value) ? value : undefined;
}

export function admobReportOptions(input: string): AdmobReportOptions | string {
  const words = input.trim().split(/\s+/u).filter(Boolean);
  const includeToday = words.includes("include_today");
  if (words.filter(word => word === "include_today").length > 1) return "include_today is given at most once";
  const options = keyedOptions(
    words.filter(word => word !== "include_today").join(" "),
    ["type", "by", "days", "start", "end", "limit", "app", "ad_unit", "platform"],
    "use [type=network|mediation] [by=date,app,…|none] [days=1-1095 | start=YYYY-MM-DD end=YYYY-MM-DD] [limit=1-250] [app=ca-app-pub-…~…] [ad_unit=ca-app-pub-…/…] [platform=android|ios] [include_today]",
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
  const start = options.get("start");
  const end = options.get("end");
  if ((start !== undefined) !== (end !== undefined)) return "provide both start=YYYY-MM-DD and end=YYYY-MM-DD";
  if (start !== undefined && (options.has("days") || includeToday)) {
    return "start/end cannot be combined with days or include_today";
  }
  if (start !== undefined && end !== undefined) {
    if (!parseIsoCalendarDate(start) || !parseIsoCalendarDate(end)) {
      return "start and end must be valid YYYY-MM-DD dates";
    }
    const spanDays = Math.floor((Date.parse(`${end}T00:00:00Z`) - Date.parse(`${start}T00:00:00Z`)) / DAY_MS) + 1;
    if (spanDays < 1) return "end date must be on or after start date";
    if (spanDays > MAX_DAYS) return `date range cannot exceed ${MAX_DAYS} days`;
  }
  const bounds = reportWindowLimits(options, 7, MAX_DAYS, MAX_ROWS);
  if (typeof bounds === "string") return bounds;
  const app = options.get("app");
  if (app !== undefined && !admobAppId(app)) return "app is an AdMob app ID such as ca-app-pub-1234567890~0123456789";
  const adUnit = options.get("ad_unit");
  if (adUnit !== undefined && !admobAdUnitId(adUnit)) return "ad_unit is an AdMob ad unit ID such as ca-app-pub-1234567890/0123456789";
  const rawPlatform = options.get("platform")?.toLowerCase();
  const platform = rawPlatform !== undefined ? PLATFORMS[rawPlatform] : undefined;
  if (rawPlatform !== undefined && !platform) return "platform is android or ios";
  return {
    type,
    dimensions,
    days: bounds.days,
    limit: bounds.limit,
    includeToday,
    ...(start && end ? { start, end } : {}),
    ...(app ? { app } : {}),
    ...(adUnit ? { adUnit } : {}),
    ...(platform ? { platform } : {}),
  };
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
  if (options.app) dimensionFilters.push({ dimension: "APP", matchesAny: { values: [options.app] } });
  if (options.adUnit) dimensionFilters.push({ dimension: "AD_UNIT", matchesAny: { values: [options.adUnit] } });
  if (options.platform) dimensionFilters.push({ dimension: "PLATFORM", matchesAny: { values: [options.platform] } });
  const firstDimension = options.dimensions[0];
  const sortConditions = firstDimension && TIME_DIMENSIONS.has(firstDimension)
    ? [{ dimension: firstDimension, order: "DESCENDING" }]
    : [{ metric: "ESTIMATED_EARNINGS", order: "DESCENDING" }];
  return {
    reportSpec: {
      dateRange: {
        startDate: parseIsoCalendarDate(range.start)!,
        endDate: parseIsoCalendarDate(range.end)!,
      },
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

function formatRate(value: number): string {
  return Number.isInteger(value) ? String(value) : value.toFixed(4).replace(/0+$/u, "").replace(/\.$/u, "");
}

function formatMetricCell(entry: unknown): string {
  const metric = record(entry);
  if (metric.microsValue !== undefined) return formatMicros(String(metric.microsValue));
  if (metric.integerValue !== undefined) return text(metric.integerValue);
  if (typeof metric.doubleValue === "number" && Number.isFinite(metric.doubleValue)) return formatRate(metric.doubleValue);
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

/** Compute an exact period TOTAL row when all matching rows are present. */
function buildTotalRow(dimensions: readonly string[], metrics: readonly string[], rowObjs: readonly Record<string, unknown>[]): string[] | undefined {
  if (rowObjs.length < 2) return undefined;
  let earningsMicros = 0n;
  let hasEarnings = false;
  const sums = new Map<string, bigint>();
  const addInt = (name: string, raw: unknown) => {
    const str = typeof raw === "string" || typeof raw === "number" ? String(raw) : "";
    if (!/^-?\d+$/u.test(str)) return;
    sums.set(name, (sums.get(name) ?? 0n) + BigInt(str));
  };
  for (const row of rowObjs) {
    const mv = record(row.metricValues);
    const earn = record(mv.ESTIMATED_EARNINGS).microsValue;
    if (earn !== undefined && /^-?\d+$/u.test(String(earn))) {
      earningsMicros += BigInt(String(earn));
      hasEarnings = true;
    }
    for (const countMetric of ["IMPRESSIONS", "CLICKS", "AD_REQUESTS", "MATCHED_REQUESTS"]) {
      const iv = record(mv[countMetric]).integerValue;
      if (iv !== undefined) addInt(countMetric, iv);
    }
  }
  const impressions = sums.get("IMPRESSIONS");
  const clicks = sums.get("CLICKS");
  const adRequests = sums.get("AD_REQUESTS");
  const matchedRequests = sums.get("MATCHED_REQUESTS");
  const dimCells = dimensions.length ? ["TOTAL", ...Array<string>(dimensions.length - 1).fill("")] : ["TOTAL"];
  const metricCells = metrics.map(metric => {
    if (metric === "ESTIMATED_EARNINGS") return hasEarnings ? formatMicros(earningsMicros.toString()) : "";
    if (metric === "IMPRESSIONS" || metric === "CLICKS" || metric === "AD_REQUESTS" || metric === "MATCHED_REQUESTS") {
      return sums.has(metric) ? sums.get(metric)!.toString() : "";
    }
    if (metric === "IMPRESSION_CTR" && clicks !== undefined && impressions !== undefined && impressions > 0n) {
      return formatRate(Number(clicks) / Number(impressions));
    }
    if ((metric === "IMPRESSION_RPM" || metric === "OBSERVED_ECPM") && hasEarnings && impressions !== undefined && impressions > 0n) {
      const rpmMicros = (earningsMicros * 1_000n) / impressions;
      return formatMicros(rpmMicros.toString());
    }
    if (metric === "MATCH_RATE" && matchedRequests !== undefined && adRequests !== undefined && adRequests > 0n) {
      return formatRate(Number(matchedRequests) / Number(adRequests));
    }
    if (metric === "SHOW_RATE" && impressions !== undefined && matchedRequests !== undefined && matchedRequests > 0n) {
      return formatRate(Number(impressions) / Number(matchedRequests));
    }
    return "";
  });
  return [...dimCells, ...metricCells];
}

function admobRequest(url: string, credentials: Readonly<Record<string, string>>, json?: unknown): Promise<Record<string, unknown>> {
  return providerJson(url, {
    ...(json !== undefined ? { method: "POST", json } : {}),
    headers: googleHeaders(credentials, ADMOB_SERVICE),
  });
}

function accountReadAction(
  parseText: (textInput: string) => Record<string, string> | string,
  execute: ConnectorAction["execute"],
): ConnectorAction {
  return {
    effect: "read",
    requires: ["oauthToken"],
    parse(statement) {
      const account = publisherAccount(statement.target);
      if (!account) return "name an account: pub-1234567890123456";
      const extra = parseText(statement.text);
      return typeof extra === "string" ? extra : { account, ...extra };
    },
    execute,
  };
}

const ADMOB_GATEWAY = createDeclarativeGatewayActions({
  providerId: "googleadmob",
  providerName: ADMOB_SERVICE,
  requires: ["oauthToken"],
  resolveUrl: (_credentials, path) => providerUrl("https://admob.googleapis.com", path),
  headers: credentials => googleHeaders(credentials, ADMOB_SERVICE),
  recipes: [
    "All routes are read-only (`admob.readonly` scope). Example: `@googleadmob:api_read:/v1/accounts/pub-1234567890/apps select=apps[].{appId,platform,appApprovalState}`.",
    "Use `@googleadmob:report:<pub-…>` for timezone-aligned earnings tables with micros converted to currency units, or `POST:/v1/accounts/{account}/networkReport:generate` / `mediationReport:generate` for custom specs.",
    "Report endpoints return a JSON array of `{header}`, `{row}` and `{footer}` elements; use `select=[].row` to project rows.",
  ],
  routes: [
    { method: "GET", pattern: "/v1/accounts", effect: "read", summary: "List AdMob publisher accounts" },
    { method: "GET", pattern: "/v1/accounts/{account}", effect: "read", params: PUB_ACCOUNT_PARAM, summary: "Read one AdMob publisher account (time zone & currency)" },
    { method: "GET", pattern: "/v1/accounts/{account}/apps", effect: "read", params: PUB_ACCOUNT_PARAM, summary: "List apps in an AdMob account" },
    { method: "GET", pattern: "/v1/accounts/{account}/adUnits", effect: "read", params: PUB_ACCOUNT_PARAM, summary: "List ad units in an AdMob account" },
    { method: "POST", pattern: "/v1/accounts/{account}/networkReport:generate", effect: "read", params: PUB_ACCOUNT_PARAM, summary: "Generate custom AdMob Network report" },
    { method: "POST", pattern: "/v1/accounts/{account}/mediationReport:generate", effect: "read", params: PUB_ACCOUNT_PARAM, summary: "Generate custom AdMob Mediation report" },
    { method: "GET", pattern: "/v1beta/accounts", effect: "read", summary: "List AdMob publisher accounts (v1beta)" },
    { method: "GET", pattern: "/v1beta/accounts/{account}", effect: "read", params: PUB_ACCOUNT_PARAM, summary: "Read one AdMob publisher account (v1beta)" },
    { method: "GET", pattern: "/v1beta/accounts/{account}/apps", effect: "read", params: PUB_ACCOUNT_PARAM, summary: "List apps in an AdMob account (v1beta)" },
    { method: "GET", pattern: "/v1beta/accounts/{account}/adUnits", effect: "read", params: PUB_ACCOUNT_PARAM, summary: "List ad units in an AdMob account (v1beta)" },
    { method: "GET", pattern: "/v1beta/accounts/{account}/adUnits/{adUnit}/adUnitMappings", effect: "read", params: AD_UNIT_SEGMENT, summary: "List mediation ad unit mappings (v1beta)" },
    { method: "GET", pattern: "/v1beta/accounts/{account}/mediationGroups", effect: "read", params: PUB_ACCOUNT_PARAM, summary: "List mediation groups (v1beta)" },
    { method: "GET", pattern: "/v1beta/accounts/{account}/adSources", effect: "read", params: PUB_ACCOUNT_PARAM, summary: "List ad sources (v1beta)" },
    { method: "GET", pattern: "/v1beta/accounts/{account}/adSources/{adSource}/adapters", effect: "read", params: AD_SOURCE_SEGMENT, summary: "List adapters for an ad source (v1beta)" },
    { method: "POST", pattern: "/v1beta/accounts/{account}/networkReport:generate", effect: "read", params: PUB_ACCOUNT_PARAM, summary: "Generate custom AdMob Network report (v1beta)" },
    { method: "POST", pattern: "/v1beta/accounts/{account}/mediationReport:generate", effect: "read", params: PUB_ACCOUNT_PARAM, summary: "Generate custom AdMob Mediation report (v1beta)" },
    { method: "POST", pattern: "/v1beta/accounts/{account}/campaignReport:generate", effect: "read", params: PUB_ACCOUNT_PARAM, summary: "Generate custom AdMob Campaign report (v1beta)" },
  ],
});

export const GOOGLE_ADMOB_ACTIONS: Record<string, ConnectorAction> = {
  ...ADMOB_GATEWAY,
  list_accounts: {
    effect: "read", requires: ["oauthToken"],
    parse: statement => statement.target === "*" && !statement.text.trim() ? {} : "use @googleadmob:list_accounts:*",
    async execute({ credentials }) {
      const result = await admobRequest(`${ADMOB_API}/accounts?pageSize=${MAX_ROWS}`, credentials);
      if (result.account !== undefined && !Array.isArray(result.account)) {
        throw new ProviderRequestError(502, "Google did not return an AdMob account list");
      }
      const accounts = ((result.account as unknown[] | undefined) ?? []).slice(0, MAX_ROWS);
      const lines = accounts.map(value => {
        const account = record(value);
        return [text(account.name), text(account.publisherId), text(account.reportingTimeZone), text(account.currencyCode)].join("\t");
      });
      return {
        summary: "AdMob accounts (name, publisher id, reporting time zone, currency):\n" +
          quoteRetrievedText(lines.join("\n") || "(no AdMob accounts for the connected Google account)"),
      };
    },
  },
  list_apps: accountReadAction(
    raw => raw.trim() ? "use @googleadmob:list_apps:<pub-…>" : {},
    async ({ credentials }, input) => {
      const result = await admobRequest(`${ADMOB_API}/${input.account}/apps?pageSize=${MAX_ROWS}`, credentials);
      if (result.apps !== undefined && !Array.isArray(result.apps)) {
        throw new ProviderRequestError(502, "Google did not return an AdMob app list");
      }
      const apps = ((result.apps as unknown[] | undefined) ?? []).slice(0, MAX_ROWS);
      const lines = apps.map(value => {
        const app = record(value);
        const linked = record(app.linkedAppInfo);
        const manual = record(app.manualAppInfo);
        return [
          text(app.appId),
          text(app.platform),
          text(linked.displayName) || text(manual.displayName),
          text(linked.appStoreId),
          text(app.appApprovalState),
        ].join("\t");
      });
      return {
        summary: `AdMob apps for ${input.account} (app id, platform, display name, store id, approval state):\n` +
          quoteRetrievedText(lines.join("\n") || "(no AdMob apps for this account)"),
      };
    },
  ),
  list_adunits: accountReadAction(
    (raw): Record<string, string> | string => {
      const options = keyedOptions(raw, ["app"], "use @googleadmob:list_adunits:<pub-…> [app=ca-app-pub-…~…]");
      if (typeof options === "string") return options;
      const app = options.get("app");
      if (app !== undefined && !admobAppId(app)) return "app is an AdMob app ID such as ca-app-pub-1234567890~0123456789";
      return app ? { app } : {};
    },
    async ({ credentials }, input) => {
      const result = await admobRequest(`${ADMOB_API}/${input.account}/adUnits?pageSize=${MAX_ROWS}`, credentials);
      if (result.adUnits !== undefined && !Array.isArray(result.adUnits)) {
        throw new ProviderRequestError(502, "Google did not return an AdMob ad unit list");
      }
      const all = (result.adUnits as unknown[] | undefined) ?? [];
      const filtered = (input.app ? all.filter(item => record(item).appId === input.app) : all).slice(0, MAX_ROWS);
      const lines = filtered.map(value => {
        const unit = record(value);
        const adTypes = Array.isArray(unit.adTypes) ? unit.adTypes.map(item => text(item)).filter(Boolean).join(",") : "";
        return [text(unit.adUnitId), text(unit.displayName), text(unit.adFormat), text(unit.appId), adTypes].join("\t");
      });
      return {
        summary: `AdMob ad units for ${input.account}${input.app ? ` (app ${input.app})` : ""} (ad unit id, display name, format, app id, ad types):\n` +
          quoteRetrievedText(lines.join("\n") || "(no matching AdMob ad units)"),
      };
    },
  ),
  report: accountReadAction(
    raw => {
      const options = admobReportOptions(raw);
      return typeof options === "string" ? options : { options: JSON.stringify(options) };
    },
    async ({ credentials }, input) => {
      const options = JSON.parse(input.options!) as AdmobReportOptions;
      const accountInfo = await admobRequest(`${ADMOB_API}/${input.account}`, credentials);
      const timeZone = typeof accountInfo.reportingTimeZone === "string" ? accountInfo.reportingTimeZone : "";
      let range: { start: string; end: string };
      try {
        if (!timeZone) throw new Error("missing");
        range = options.start && options.end
          ? { start: options.start, end: options.end }
          : accountDays(timeZone, options.days, options.includeToday);
      } catch {
        throw new ProviderRequestError(502, "Google did not return the AdMob account reporting time zone");
      }
      const endpoint = options.type === "mediation" ? "mediationReport:generate" : "networkReport:generate";
      const raw = await admobRequest(`${ADMOB_API}/${input.account}/${endpoint}`, credentials, admobReportBody(options, range, timeZone));
      if (!Array.isArray(raw.items)) {
        throw new ProviderRequestError(502, "Google did not return an AdMob report");
      }
      let headerObj: Record<string, unknown> = {};
      let footerObj: Record<string, unknown> = {};
      const rowObjs: Record<string, unknown>[] = [];
      for (const chunk of raw.items as unknown[]) {
        const entry = record(chunk);
        if (entry.header && typeof entry.header === "object") headerObj = record(entry.header);
        if (entry.row && typeof entry.row === "object") rowObjs.push(record(entry.row));
        if (entry.footer && typeof entry.footer === "object") footerObj = record(entry.footer);
      }
      const currency = text(record(headerObj.localizationSettings).currencyCode) || text(accountInfo.currencyCode);
      const metrics = admobReportMetrics(options);
      const dimensions = [...options.dimensions];
      if (dimensions.includes("AD_UNIT") && !dimensions.includes("APP") &&
          rowObjs.some(row => record(row.dimensionValues).APP !== undefined)) {
        dimensions.push("APP");
      }
      const headers = [
        ...dimensions,
        ...metrics.map(metric => currency && CURRENCY_METRICS.has(metric) ? `${metric} (${currency})` : metric),
      ];
      const shownObjs = rowObjs.slice(0, MAX_ROWS);
      const rows = shownObjs.map(row => {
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
      const truncated = Number.isSafeInteger(matchingRowCount) && matchingRowCount > rows.length;
      const totalRow = !truncated ? buildTotalRow(dimensions, metrics, shownObjs) : undefined;
      const filterNotes = [
        ...(options.app ? [`app=${options.app}`] : []),
        ...(options.adUnit ? [`ad_unit=${options.adUnit}`] : []),
        ...(options.platform ? [`platform=${options.platform}`] : []),
      ];
      const notes = [
        ...(options.includeToday ? ["today's figures are estimates and keep changing"] : []),
        ...(options.type === "network" && options.dimensions.includes("AD_TYPE")
          ? ["AD_TYPE omits AD_REQUESTS, MATCH_RATE and IMPRESSION_RPM"] : []),
        ...(truncated ? [`showing ${rows.length} of ${matchingRowCount} matching rows`] : []),
        ...warnings,
      ];
      const lines = [headers.join("\t"), ...rows, ...(totalRow ? [totalRow.join("\t")] : [])];
      return {
        summary: `AdMob ${options.type} report for ${input.account}${filterNotes.length ? ` (${filterNotes.join(", ")})` : ""}, ` +
          `${range.start} to ${range.end} in the account reporting time zone (${text(timeZone)}` +
          `${notes.length ? `; ${notes.join("; ")}` : ""}).\n` +
          quoteRetrievedText(rows.length ? lines.join("\n") : "(no data for this range)"),
      };
    },
  ),
};

/** Confirm the grant with a real read; the account list is not stored. */
export async function verifyGoogleAdmob(credentials: Readonly<Record<string, string>>): Promise<void> {
  const result = await admobRequest(`${ADMOB_API}/accounts?pageSize=1`, credentials);
  if (result.account !== undefined && !Array.isArray(result.account)) {
    throw new ProviderRequestError(502, "Google did not confirm AdMob access");
  }
}
