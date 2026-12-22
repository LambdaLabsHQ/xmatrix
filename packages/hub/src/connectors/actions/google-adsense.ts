import {
  accountDays, cell as text, extractFlagWord, googleAction, googleListArray, keyedOptions, mappedChoices,
  PUB_ACCOUNT_PARAM, publisherAccount, quotedReport, reportWindowLimits, setDateSearchParams, starReadAction,
} from "./google-report";
export { accountDays };
export { publisherAccount as adsenseAccount };
import { googleHeaders, googleJson } from "./google-headers";
import { createDeclarativeGatewayActions, gatewayRoutes } from "../gateway";
import { ProviderRequestError, providerUrl } from "../http";
import type { ConnectorAction } from "../provider";
import { record } from "../record";

const API = "https://adsense.googleapis.com/v2", SERVICE = "Google AdSense";
const DOMAIN = /^(?=.{1,253}$)(?:[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?\.)+[a-z]{2,63}$/u;
const DIMENSIONS: Record<string, string> = {
  date: "DATE", month: "MONTH", domain: "DOMAIN_NAME", site: "OWNED_SITE_DOMAIN_NAME",
  country: "COUNTRY_NAME", platform: "PLATFORM_TYPE_NAME", page: "PAGE_URL", format: "AD_FORMAT_NAME", ad_unit: "AD_UNIT_NAME",
};
const METRICS = ["ESTIMATED_EARNINGS", "PAGE_VIEWS", "PAGE_VIEWS_RPM", "IMPRESSIONS", "CLICKS", "AD_REQUESTS",
  "AD_REQUESTS_COVERAGE", "ACTIVE_VIEW_VIEWABILITY"];
const MAX_ROWS = 250, MAX_DAYS = 1_095;
const NO_AUTO_ADS_IN_UNIT_SPLIT = "Auto ads have no ad unit name, so an ad_unit split leaves them out; read them with by=format or by=none.";

export interface AdsenseReportOptions { dimensions: string[]; days: number; limit: number; domain?: string; includeToday: boolean }

export function adsenseReportOptions(input: string): AdsenseReportOptions | string {
  const flag = extractFlagWord(input, "include_today");
  if (typeof flag === "string") return flag;
  const options = keyedOptions(flag.rest, ["by", "days", "limit", "domain"],
    "use by=<date,format,…|none> days=<1-1095> limit=<1-250> domain=<example.com> include_today");
  if (typeof options === "string") return options;
  const by = options.get("by") ?? "date", dimensions = mappedChoices(by === "none" ? [] : by.split(","), DIMENSIONS, 2);
  if (!dimensions) return `by is none or up to two of ${Object.keys(DIMENSIONS).join(", ")}`;
  const bounds = reportWindowLimits(options, 7, MAX_DAYS, MAX_ROWS);
  if (typeof bounds === "string") return bounds;
  const domain = options.get("domain")?.toLowerCase();
  if (domain !== undefined && !DOMAIN.test(domain)) return "domain is a host name such as example.com";
  return { dimensions, days: bounds.days, limit: bounds.limit, includeToday: flag.present, ...(domain ? { domain } : {}) };
}

export function adsenseReportUrl(account: string, options: AdsenseReportOptions, range: { start: string; end: string }): URL {
  const url = new URL(`${API}/${account}/reports:generate`);
  url.searchParams.set("dateRange", "CUSTOM");
  setDateSearchParams(url.searchParams, "startDate", range.start);
  setDateSearchParams(url.searchParams, "endDate", range.end);
  for (const d of options.dimensions) url.searchParams.append("dimensions", d);
  for (const m of METRICS) url.searchParams.append("metrics", m);
  if (options.domain) url.searchParams.append("filters", `DOMAIN_NAME==${options.domain}`);
  url.searchParams.append("orderBy", options.dimensions[0] === "DATE" ? "-DATE" : "-ESTIMATED_EARNINGS");
  url.searchParams.set("limit", String(options.limit));
  return url;
}

const cells = (row: unknown): string[] => {
  const v = record(row).cells;
  return Array.isArray(v) ? v.map(c => text(record(c).value)) : [];
};
const get = (url: string, credentials: Readonly<Record<string, string>>) => googleJson(credentials, SERVICE, url);

const ADSENSE_GATEWAY = createDeclarativeGatewayActions({
  providerId: "googleadsense", providerName: SERVICE, requires: ["oauthToken"],
  resolveUrl: (_credentials, path) => providerUrl("https://adsense.googleapis.com", path),
  headers: credentials => googleHeaders(credentials, SERVICE),
  recipes: [
    "All routes are read-only (`adsense.readonly` scope). Example: `@googleadsense:api_read:/v2/accounts/pub-1234567890/sites select=sites[].{domain,state,autoAdsEnabled}`.",
    "Use `@googleadsense:report:<pub-…>` for timezone-aligned earnings tables, or `GET /v2/accounts/{account}/reports:generate` for custom metrics.",
  ],
  routes: gatewayRoutes([
    ["/v2/accounts", "List AdSense accounts"],
    ["/v2/accounts/{account}", "Read one AdSense account", { params: PUB_ACCOUNT_PARAM }],
    ["/v2/accounts/{account}/sites", "List sites and Auto ads status", { params: PUB_ACCOUNT_PARAM }],
    ["/v2/accounts/{account}/adclients", "List ad clients (AFC)", { params: PUB_ACCOUNT_PARAM }],
    ["/v2/accounts/{account}/adclients/{adclient}/adunits", "List ad units for an ad client", { params: PUB_ACCOUNT_PARAM }],
    ["/v2/accounts/{account}/payments", "Read unpaid balance and past payments", { params: PUB_ACCOUNT_PARAM }],
    ["/v2/accounts/{account}/alerts", "List active AdSense alerts", { params: PUB_ACCOUNT_PARAM }],
    ["/v2/accounts/{account}/policyIssues", "List AdSense policy issues", { params: PUB_ACCOUNT_PARAM }],
    ["/v2/accounts/{account}/reports:generate", "Generate custom AdSense report", { params: PUB_ACCOUNT_PARAM }],
  ]),
});

export const GOOGLE_ADSENSE_ACTIONS: Record<string, ConnectorAction> = {
  ...ADSENSE_GATEWAY,
  list_accounts: starReadAction("use @googleadsense:list_accounts:*", async ({ credentials }) => {
    const result = await get(`${API}/accounts`, credentials);
    const lines = googleListArray(result.accounts, "Google did not return an AdSense account list").slice(0, MAX_ROWS)
      .map(a => [text(a.name), text(a.displayName), text(a.state), text(record(a.timeZone).id)].join("\t"));
    return quotedReport("AdSense accounts (name, display name, state, time zone):",
      lines.join("\n") || "(no AdSense accounts for the connected Google account)");
  }),
  report: googleAction("read", statement => {
    const account = publisherAccount(statement.target);
    if (!account) return "name an account: pub-1234567890123456";
    const options = adsenseReportOptions(statement.text);
    return typeof options === "string" ? options : { account, options: JSON.stringify(options) };
  }, async ({ credentials }, input) => {
    const options = JSON.parse(input.options!) as AdsenseReportOptions;
    const timeZone = record((await get(`${API}/${input.account}`, credentials)).timeZone).id;
    let range: { start: string; end: string };
    try { range = accountDays(String(timeZone), options.days, options.includeToday); }
    catch { throw new ProviderRequestError(502, "Google did not return the AdSense account time zone"); }
    const result = await get(adsenseReportUrl(input.account!, options, range).href, credentials);
    if (!Array.isArray(result.headers) || (result.rows !== undefined && !Array.isArray(result.rows))) {
      throw new ProviderRequestError(502, "Google did not return an AdSense report");
    }
    const headers = (result.headers as unknown[]).map(v => {
      const h = record(v);
      return h.currencyCode ? `${text(h.name)} (${text(h.currencyCode)})` : text(h.name);
    });
    const rows = ((result.rows as unknown[] | undefined) ?? []).map(row => cells(row).join("\t"));
    const totals = cells(result.totals);
    const lines = [headers.join("\t"), ...rows, ...(totals.length ? [`TOTAL\t${totals.filter(Boolean).join("\t")}`] : [])];
    return quotedReport(
      `AdSense ${options.domain ?? "earnings"} for ${input.account}, ${range.start} to ${range.end} in the account time zone `
      + `(${text(timeZone)}${options.includeToday ? "; today's figures are estimates and keep changing" : ""}).`
        + (options.dimensions.includes("AD_UNIT_NAME") ? ` ${NO_AUTO_ADS_IN_UNIT_SPLIT}` : ""),
      rows.length ? lines.join("\n") : "(no data for this range)",
    );
  }),
};

export async function verifyGoogleAdsense(credentials: Readonly<Record<string, string>>): Promise<void> {
  googleListArray((await get(`${API}/accounts`, credentials)).accounts, "Google did not confirm AdSense access");
}
