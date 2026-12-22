import {
  accountDays, cell as text, extractFlagWord, formatCompactDate, googleAction, googleListArray, keyedOptions,
  mappedChoices, parseIsoCalendarDate, PUB_ACCOUNT_PARAM, publisherAccount, quotedReport, reportWindowLimits, starReadAction,
} from "./google-report";
import { googleHeaders, googleJson } from "./google-headers";
import { createDeclarativeGatewayActions, gatewayRoutes } from "../gateway";
import { record } from "../record";
import { ProviderRequestError, providerUrl } from "../http";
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
  date: "DATE", month: "MONTH", week: "WEEK", app: "APP", ad_unit: "AD_UNIT", format: "FORMAT",
  platform: "PLATFORM", country: "COUNTRY", os_version: "MOBILE_OS_VERSION", sdk_version: "GMA_SDK_VERSION",
  app_version: "APP_VERSION_NAME", serving_restriction: "SERVING_RESTRICTION",
};
const NETWORK_DIMENSIONS: Record<string, string> = { ...COMMON_DIMENSIONS, ad_type: "AD_TYPE" };
const MEDIATION_DIMENSIONS: Record<string, string> = {
  ...COMMON_DIMENSIONS, ad_source: "AD_SOURCE", ad_source_instance: "AD_SOURCE_INSTANCE", mediation_group: "MEDIATION_GROUP",
};
const NETWORK_METRICS = ["ESTIMATED_EARNINGS", "IMPRESSIONS", "CLICKS", "IMPRESSION_CTR", "IMPRESSION_RPM",
  "AD_REQUESTS", "MATCHED_REQUESTS", "MATCH_RATE", "SHOW_RATE"] as const;
const AD_TYPE_INCOMPATIBLE_METRICS = new Set(["AD_REQUESTS", "MATCH_RATE", "IMPRESSION_RPM"]);
const MEDIATION_METRICS = ["ESTIMATED_EARNINGS", "IMPRESSIONS", "CLICKS", "IMPRESSION_CTR", "OBSERVED_ECPM",
  "AD_REQUESTS", "MATCHED_REQUESTS", "MATCH_RATE"] as const;
const CURRENCY_METRICS = new Set(["ESTIMATED_EARNINGS", "IMPRESSION_RPM", "OBSERVED_ECPM"]);
const PLATFORMS: Record<string, string> = { android: "Android", ios: "iOS" };
const MAX_ROWS = 250, MAX_DAYS = 1_095, DAY_MS = 86_400_000;

export type AdmobReportType = "network" | "mediation";
export interface AdmobReportOptions {
  type: AdmobReportType; dimensions: string[]; days: number; limit: number;
  start?: string; end?: string; app?: string; adUnit?: string; platform?: string; includeToday: boolean;
}

export const admobAppId = (value: string): string | undefined => (APP_ID.test(value) ? value : undefined);
export const admobAdUnitId = (value: string): string | undefined => (AD_UNIT_ID.test(value) ? value : undefined);

export function admobReportOptions(input: string): AdmobReportOptions | string {
  const flag = extractFlagWord(input, "include_today");
  if (typeof flag === "string") return flag;
  const includeToday = flag.present;
  const options = keyedOptions(flag.rest, ["type", "by", "days", "start", "end", "limit", "app", "ad_unit", "platform"],
    "use [type=network|mediation] [by=date,app,…|none] [days=1-1095 | start=YYYY-MM-DD end=YYYY-MM-DD] [limit=1-250] "
      + "[app=ca-app-pub-…~…] [ad_unit=ca-app-pub-…/…] [platform=android|ios] [include_today]");
  if (typeof options === "string") return options;
  const rawType = (options.get("type") ?? "network").toLowerCase();
  if (rawType !== "network" && rawType !== "mediation") return "type is network or mediation";
  const dimensionMap = rawType === "mediation" ? MEDIATION_DIMENSIONS : NETWORK_DIMENSIONS;
  const by = options.get("by") ?? "date", dimensions = mappedChoices(by === "none" ? [] : by.split(","), dimensionMap, 3);
  if (!dimensions) return `by is none or up to three of ${Object.keys(dimensionMap).join(", ")}`;
  if (dimensions.filter(d => TIME_DIMENSIONS.has(d)).length > 1) return "specify at most one time dimension (date, month or week)";
  const start = options.get("start"), end = options.get("end");
  if ((start !== undefined) !== (end !== undefined)) return "provide both start=YYYY-MM-DD and end=YYYY-MM-DD";
  if (start !== undefined && (options.has("days") || includeToday)) return "start/end cannot be combined with days or include_today";
  if (start !== undefined && end !== undefined) {
    if (!parseIsoCalendarDate(start) || !parseIsoCalendarDate(end)) return "start and end must be valid YYYY-MM-DD dates";
    const spanDays = Math.floor((Date.parse(`${end}T00:00:00Z`) - Date.parse(`${start}T00:00:00Z`)) / DAY_MS) + 1;
    if (spanDays < 1) return "end date must be on or after start date";
    if (spanDays > MAX_DAYS) return `date range cannot exceed ${MAX_DAYS} days`;
  }
  const bounds = reportWindowLimits(options, 7, MAX_DAYS, MAX_ROWS);
  if (typeof bounds === "string") return bounds;
  const app = options.get("app"), adUnit = options.get("ad_unit"), rawPlatform = options.get("platform")?.toLowerCase();
  if (app !== undefined && !admobAppId(app)) return "app is an AdMob app ID such as ca-app-pub-1234567890~0123456789";
  if (adUnit !== undefined && !admobAdUnitId(adUnit)) return "ad_unit is an AdMob ad unit ID such as ca-app-pub-1234567890/0123456789";
  const platform = rawPlatform !== undefined ? PLATFORMS[rawPlatform] : undefined;
  if (rawPlatform !== undefined && !platform) return "platform is android or ios";
  return {
    type: rawType, dimensions, days: bounds.days, limit: bounds.limit, includeToday,
    ...(start && end ? { start, end } : {}), ...(app ? { app } : {}), ...(adUnit ? { adUnit } : {}), ...(platform ? { platform } : {}),
  };
}

export const admobReportMetrics = (options: AdmobReportOptions): string[] =>
  options.type === "mediation" ? [...MEDIATION_METRICS]
    : options.dimensions.includes("AD_TYPE") ? NETWORK_METRICS.filter(m => !AD_TYPE_INCOMPATIBLE_METRICS.has(m)) : [...NETWORK_METRICS];

export function admobReportBody(options: AdmobReportOptions, range: { start: string; end: string }, timeZone: string): Record<string, unknown> {
  const dimensionFilters = [
    options.app && { dimension: "APP", matchesAny: { values: [options.app] } },
    options.adUnit && { dimension: "AD_UNIT", matchesAny: { values: [options.adUnit] } },
    options.platform && { dimension: "PLATFORM", matchesAny: { values: [options.platform] } },
  ].filter(Boolean);
  const first = options.dimensions[0];
  return {
    reportSpec: {
      dateRange: { startDate: parseIsoCalendarDate(range.start)!, endDate: parseIsoCalendarDate(range.end)! },
      ...(options.dimensions.length ? { dimensions: options.dimensions } : {}),
      metrics: admobReportMetrics(options),
      ...(dimensionFilters.length ? { dimensionFilters } : {}),
      sortConditions: [first && TIME_DIMENSIONS.has(first) ? { dimension: first, order: "DESCENDING" } : { metric: "ESTIMATED_EARNINGS", order: "DESCENDING" }],
      maxReportRows: options.limit, timeZone,
    },
  };
}

export function formatMicros(raw: string): string {
  if (!/^-?\d+$/u.test(raw)) return text(raw);
  const micros = BigInt(raw), negative = micros < 0n, abs = negative ? -micros : micros;
  return `${negative ? "-" : ""}${abs / 1_000_000n}.${(abs % 1_000_000n).toString().padStart(6, "0").replace(/0+$/u, "").padEnd(2, "0")}`;
}

const formatRate = (value: number): string => Number.isInteger(value) ? String(value) : value.toFixed(4).replace(/0+$/u, "").replace(/\.$/u, "");

function formatMetricCell(entry: unknown): string {
  const m = record(entry);
  if (m.microsValue !== undefined) return formatMicros(String(m.microsValue));
  if (m.integerValue !== undefined) return text(m.integerValue);
  return typeof m.doubleValue === "number" && Number.isFinite(m.doubleValue) ? formatRate(m.doubleValue) : "";
}

function formatDimensionCell(dimension: string, entry: unknown): string {
  const c = record(entry), value = text(c.value), label = text(c.displayLabel);
  if (dimension === "DATE" || dimension === "WEEK") return formatCompactDate(value, "day");
  if (dimension === "MONTH") return formatCompactDate(value, "month");
  return label && value && label !== value ? `${label} (${value})` : label || value;
}

function buildTotalRow(dimensions: readonly string[], metrics: readonly string[], rowObjs: readonly Record<string, unknown>[]): string[] | undefined {
  if (rowObjs.length < 2) return undefined;
  let earningsMicros = 0n, hasEarnings = false;
  const sums = new Map<string, bigint>();
  for (const row of rowObjs) {
    const mv = record(row.metricValues), earn = record(mv.ESTIMATED_EARNINGS).microsValue;
    if (earn !== undefined && /^-?\d+$/u.test(String(earn))) {
      earningsMicros += BigInt(String(earn));
      hasEarnings = true;
    }
    for (const name of ["IMPRESSIONS", "CLICKS", "AD_REQUESTS", "MATCHED_REQUESTS"]) {
      const iv = record(mv[name]).integerValue, str = typeof iv === "string" || typeof iv === "number" ? String(iv) : "";
      if (/^-?\d+$/u.test(str)) sums.set(name, (sums.get(name) ?? 0n) + BigInt(str));
    }
  }
  const impressions = sums.get("IMPRESSIONS"), clicks = sums.get("CLICKS"), adRequests = sums.get("AD_REQUESTS"),
    matchedRequests = sums.get("MATCHED_REQUESTS");
  const ratio = (num?: bigint, den?: bigint) => (num !== undefined && den !== undefined && den > 0n ? formatRate(Number(num) / Number(den)) : "");
  return [
    ...(dimensions.length ? ["TOTAL", ...Array<string>(dimensions.length - 1).fill("")] : ["TOTAL"]),
    ...metrics.map(m => {
      if (m === "ESTIMATED_EARNINGS") return hasEarnings ? formatMicros(earningsMicros.toString()) : "";
      if (sums.has(m)) return sums.get(m)!.toString();
      if (m === "IMPRESSION_CTR") return ratio(clicks, impressions);
      if ((m === "IMPRESSION_RPM" || m === "OBSERVED_ECPM") && hasEarnings && impressions
        && impressions > 0n) return formatMicros(((earningsMicros * 1_000n) / impressions).toString());
      return m === "MATCH_RATE" ? ratio(matchedRequests, adRequests) : m === "SHOW_RATE" ? ratio(impressions, matchedRequests) : "";
    }),
  ];
}

const admobRequest = (url: string, credentials: Readonly<Record<string, string>>, json?: unknown) =>
  googleJson(credentials, ADMOB_SERVICE, url, json !== undefined ? { method: "POST", json } : {});

const accountReadAction = (parseText: (t: string) => Record<string, string> | string, execute: ConnectorAction["execute"]): ConnectorAction =>
  googleAction("read", s => {
    const account = publisherAccount(s.target);
    if (!account) return "name an account: pub-1234567890123456";
    const extra = parseText(s.text);
    return typeof extra === "string" ? extra : { account, ...extra };
  }, execute);

const ADMOB_GATEWAY = createDeclarativeGatewayActions({
  providerId: "googleadmob", providerName: ADMOB_SERVICE, requires: ["oauthToken"],
  resolveUrl: (_credentials, path) => providerUrl("https://admob.googleapis.com", path),
  headers: credentials => googleHeaders(credentials, ADMOB_SERVICE),
  recipes: [
    "All routes are read-only (`admob.readonly` scope). Example: `@googleadmob:api_read:/v1/accounts/pub-1234567890/apps select=apps[].{appId,platform,appApprovalState}`.",
    "Use `@googleadmob:report:<pub-…>` for timezone-aligned earnings tables with micros converted to currency units, or `POST:/v1/accounts/{account}/networkReport:generate` / `mediationReport:generate` for custom specs.",
    "Report endpoints return a JSON array of `{header}`, `{row}` and `{footer}` elements; use `select=[].row` to project rows.",
  ],
  routes: gatewayRoutes([
    ...(["v1", "v1beta"] as const).flatMap(v => {
      const tag = v === "v1beta" ? " (v1beta)" : "";
      return [
        [`/${v}/accounts`, `List AdMob publisher accounts${tag}`],
        [`/${v}/accounts/{account}`, `Read one AdMob publisher account${tag || " (time zone & currency)"}`, { params: PUB_ACCOUNT_PARAM }],
        [`/${v}/accounts/{account}/apps`, `List apps in an AdMob account${tag}`, { params: PUB_ACCOUNT_PARAM }],
        [`/${v}/accounts/{account}/adUnits`, `List ad units in an AdMob account${tag}`, { params: PUB_ACCOUNT_PARAM }],
        ["POST", `/${v}/accounts/{account}/networkReport:generate`, "read", `Generate custom AdMob Network report${tag}`, { params: PUB_ACCOUNT_PARAM }],
        ["POST", `/${v}/accounts/{account}/mediationReport:generate`, "read", `Generate custom AdMob Mediation report${tag}`, { params: PUB_ACCOUNT_PARAM }],
      ] as const;
    }),
    ["/v1beta/accounts/{account}/adUnits/{adUnit}/adUnitMappings", "List mediation ad unit mappings (v1beta)", { params: AD_UNIT_SEGMENT }],
    ["/v1beta/accounts/{account}/mediationGroups", "List mediation groups (v1beta)", { params: PUB_ACCOUNT_PARAM }],
    ["/v1beta/accounts/{account}/adSources", "List ad sources (v1beta)", { params: PUB_ACCOUNT_PARAM }],
    ["/v1beta/accounts/{account}/adSources/{adSource}/adapters", "List adapters for an ad source (v1beta)", { params: AD_SOURCE_SEGMENT }],
    ["POST", "/v1beta/accounts/{account}/campaignReport:generate", "read", "Generate custom AdMob Campaign report (v1beta)", { params: PUB_ACCOUNT_PARAM }],
  ]),
});

export const GOOGLE_ADMOB_ACTIONS: Record<string, ConnectorAction> = {
  ...ADMOB_GATEWAY,
  list_accounts: starReadAction("use @googleadmob:list_accounts:*", async ({ credentials }) => {
    const result = await admobRequest(`${ADMOB_API}/accounts?pageSize=${MAX_ROWS}`, credentials);
    const lines = googleListArray(result.account, "Google did not return an AdMob account list").slice(0, MAX_ROWS)
      .map(a => [text(a.name), text(a.publisherId), text(a.reportingTimeZone), text(a.currencyCode)].join("\t"));
    return quotedReport("AdMob accounts (name, publisher id, reporting time zone, currency):",
      lines.join("\n") || "(no AdMob accounts for the connected Google account)");
  }),
  list_apps: accountReadAction(raw => raw.trim() ? "use @googleadmob:list_apps:<pub-…>" : {}, async ({ credentials }, input) => {
    const result = await admobRequest(`${ADMOB_API}/${input.account}/apps?pageSize=${MAX_ROWS}`, credentials);
    const lines = googleListArray(result.apps, "Google did not return an AdMob app list").slice(0, MAX_ROWS).map(app => {
      const linked = record(app.linkedAppInfo), manual = record(app.manualAppInfo);
      return [text(app.appId), text(app.platform), text(linked.displayName) || text(manual.displayName),
        text(linked.appStoreId), text(app.appApprovalState)].join("\t");
    });
    return quotedReport(`AdMob apps for ${input.account} (app id, platform, display name, store id, approval state):`,
      lines.join("\n") || "(no AdMob apps for this account)");
  }),
  list_adunits: accountReadAction((raw): Record<string, string> | string => {
    const options = keyedOptions(raw, ["app"], "use @googleadmob:list_adunits:<pub-…> [app=ca-app-pub-…~…]");
    if (typeof options === "string") return options;
    const app = options.get("app");
    return app !== undefined && !admobAppId(app) ? "app is an AdMob app ID such as ca-app-pub-1234567890~0123456789" : app ? { app } : {};
  }, async ({ credentials }, input) => {
    const result = await admobRequest(`${ADMOB_API}/${input.account}/adUnits?pageSize=${MAX_ROWS}`, credentials);
    const all = googleListArray(result.adUnits, "Google did not return an AdMob ad unit list");
    const lines = (input.app ? all.filter(item => item.appId === input.app) : all).slice(0, MAX_ROWS).map(u => {
      const adTypes = Array.isArray(u.adTypes) ? u.adTypes.map(item => text(item)).filter(Boolean).join(",") : "";
      return [text(u.adUnitId), text(u.displayName), text(u.adFormat), text(u.appId), adTypes].join("\t");
    });
    return quotedReport(`AdMob ad units for ${input.account}${input.app ? ` (app ${input.app})` : ""} (ad unit id, display name, format, app id, ad types):`,
      lines.join("\n") || "(no matching AdMob ad units)");
  }),
  report: accountReadAction(raw => {
    const o = admobReportOptions(raw);
    return typeof o === "string" ? o : { options: JSON.stringify(o) };
  }, async ({ credentials }, input) => {
    const options = JSON.parse(input.options!) as AdmobReportOptions;
    const accountInfo = await admobRequest(`${ADMOB_API}/${input.account}`, credentials);
    const timeZone = typeof accountInfo.reportingTimeZone === "string" ? accountInfo.reportingTimeZone : "";
    let range: { start: string; end: string };
    try {
      if (!timeZone) throw new Error("missing");
      range = options.start && options.end ? { start: options.start, end: options.end } : accountDays(timeZone, options.days, options.includeToday);
    } catch { throw new ProviderRequestError(502, "Google did not return the AdMob account reporting time zone"); }
    const endpoint = options.type === "mediation" ? "mediationReport:generate" : "networkReport:generate";
    const raw = await admobRequest(`${ADMOB_API}/${input.account}/${endpoint}`, credentials, admobReportBody(options, range, timeZone));
    if (!Array.isArray(raw.items)) throw new ProviderRequestError(502, "Google did not return an AdMob report");
    let headerObj: Record<string, unknown> = {}, footerObj: Record<string, unknown> = {};
    const rowObjs: Record<string, unknown>[] = [];
    for (const chunk of raw.items as unknown[]) {
      const entry = record(chunk);
      if (entry.header && typeof entry.header === "object") headerObj = record(entry.header);
      if (entry.row && typeof entry.row === "object") rowObjs.push(record(entry.row));
      if (entry.footer && typeof entry.footer === "object") footerObj = record(entry.footer);
    }
    const currency = text(record(headerObj.localizationSettings).currencyCode) || text(accountInfo.currencyCode);
    const metrics = admobReportMetrics(options), dimensions = [...options.dimensions];
    if (dimensions.includes("AD_UNIT") && !dimensions.includes("APP") && rowObjs.some(r => record(r.dimensionValues).APP !== undefined)) dimensions.push("APP");
    const headers = [...dimensions, ...metrics.map(m => currency && CURRENCY_METRICS.has(m) ? `${m} (${currency})` : m)];
    const shownObjs = rowObjs.slice(0, MAX_ROWS);
    const rows = shownObjs.map(row => [...dimensions.map(d => formatDimensionCell(d, record(row.dimensionValues)[d])),
      ...metrics.map(m => formatMetricCell(record(row.metricValues)[m]))].join("\t"));
    const warnings = Array.isArray(footerObj.warnings) ? (footerObj.warnings as unknown[]).map(i => text(record(i).description
      || record(i).type)).filter(Boolean) : [];
    const matchingRowCount = Number(footerObj.matchingRowCount), truncated = Number.isSafeInteger(matchingRowCount) && matchingRowCount > rows.length;
    const totalRow = !truncated ? buildTotalRow(dimensions, metrics, shownObjs) : undefined;
    const filterNotes = [options.app && `app=${options.app}`, options.adUnit && `ad_unit=${options.adUnit}`,
      options.platform && `platform=${options.platform}`].filter(Boolean);
    const notes = [
      options.includeToday && "today's figures are estimates and keep changing",
      options.type === "network" && options.dimensions.includes("AD_TYPE") && "AD_TYPE omits AD_REQUESTS, MATCH_RATE and IMPRESSION_RPM",
      truncated && `showing ${rows.length} of ${matchingRowCount} matching rows`, ...warnings,
    ].filter(Boolean);
    const lines = [headers.join("\t"), ...rows, ...(totalRow ? [totalRow.join("\t")] : [])];
    return quotedReport(
      `AdMob ${options.type} report for ${input.account}${filterNotes.length ? ` (${filterNotes.join(", "
        + "")})` : ""}, ${range.start} to ${range.end} in the account reporting time zone (${text(timeZone)}${notes.length ? `; ${notes.join("; ")}` : ""}).`,
      rows.length ? lines.join("\n") : "(no data for this range)",
    );
  }),
};

export async function verifyGoogleAdmob(credentials: Readonly<Record<string, string>>): Promise<void> {
  googleListArray((await admobRequest(`${ADMOB_API}/accounts?pageSize=1`, credentials)).account, "Google did not confirm AdMob access");
}
