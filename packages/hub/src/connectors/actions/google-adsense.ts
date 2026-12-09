import { cell as text, keyedOptions, mappedChoices } from "./google-report";
import { googleHeaders } from "./google-headers";
import { quoteRetrievedText } from "./common";
import { createDeclarativeGatewayActions } from "../gateway";
import { providerJson, ProviderRequestError, providerUrl } from "../http";
import type { ConnectorAction } from "../provider";
import { record } from "../command-support";

const API = "https://adsense.googleapis.com/v2";
const SERVICE = "Google AdSense";
const ACCOUNT = /^(?:accounts\/)?(pub-\d{6,24})$/u;
const PUB_ID = { account: /^pub-\d{6,24}$/u };
const DOMAIN = /^(?=.{1,253}$)(?:[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?\.)+[a-z]{2,63}$/u;
const DIMENSIONS: Record<string, string> = {
  date: "DATE", month: "MONTH", domain: "DOMAIN_NAME", site: "OWNED_SITE_DOMAIN_NAME",
  country: "COUNTRY_NAME", platform: "PLATFORM_TYPE_NAME", page: "PAGE_URL",
  format: "AD_FORMAT_NAME", ad_unit: "AD_UNIT_NAME",
};
const METRICS = ["ESTIMATED_EARNINGS", "PAGE_VIEWS", "PAGE_VIEWS_RPM", "IMPRESSIONS", "CLICKS",
  "AD_REQUESTS", "AD_REQUESTS_COVERAGE", "ACTIVE_VIEW_VIEWABILITY"];
const MAX_ROWS = 250;
const MAX_DAYS = 1_095;
const DAY_MS = 86_400_000;
const NO_AUTO_ADS_IN_UNIT_SPLIT = "Auto ads have no ad unit name, so an ad_unit split leaves them out; read them with by=format or by=none.";

export function adsenseAccount(target: string): string | undefined {
  const match = target.match(ACCOUNT);
  return match ? `accounts/${match[1]}` : undefined;
}

export interface AdsenseReportOptions { dimensions: string[]; days: number; limit: number; domain?: string; includeToday: boolean }

export function adsenseReportOptions(input: string): AdsenseReportOptions | string {
  const words = input.trim().split(/\s+/u).filter(Boolean);
  const includeToday = words.includes("include_today");
  const options = keyedOptions(words.filter(word => word !== "include_today").join(" "), ["by", "days", "limit", "domain"],
    "use by=<date,format,…|none> days=<1-1095> limit=<1-250> domain=<example.com> include_today");
  if (typeof options === "string") return options;
  if (words.filter(word => word === "include_today").length > 1) return "include_today is given at most once";
  const by = options.get("by") ?? "date";
  const dimensions = mappedChoices(by === "none" ? [] : by.split(","), DIMENSIONS, 2);
  if (!dimensions) return `by is none or up to two of ${Object.keys(DIMENSIONS).join(", ")}`;
  const days = Number(options.get("days") ?? "7");
  const limit = Number(options.get("limit") ?? "50");
  if (!Number.isSafeInteger(days) || days < 1 || days > MAX_DAYS) return `days is a whole number from 1 to ${MAX_DAYS}`;
  if (!Number.isSafeInteger(limit) || limit < 1 || limit > MAX_ROWS) return `limit is a whole number from 1 to ${MAX_ROWS}`;
  const domain = options.get("domain")?.toLowerCase();
  if (domain !== undefined && !DOMAIN.test(domain)) return "domain is a host name such as example.com";
  return { dimensions, days, limit, includeToday, ...(domain ? { domain } : {}) };
}

export function accountDays(timeZone: string, days: number, includeToday: boolean, now = Date.now()): { start: string; end: string } {
  const today = new Intl.DateTimeFormat("en-CA", { timeZone, year: "numeric", month: "2-digit", day: "2-digit" }).format(now);
  const end = Date.parse(`${today}T00:00:00Z`) - (includeToday ? 0 : DAY_MS);
  return { start: new Date(end - (days - 1) * DAY_MS).toISOString().slice(0, 10), end: new Date(end).toISOString().slice(0, 10) };
}

export function adsenseReportUrl(account: string, options: AdsenseReportOptions, range: { start: string; end: string }): URL {
  const url = new URL(`${API}/${account}/reports:generate`);
  url.searchParams.set("dateRange", "CUSTOM");
  for (const [prefix, day] of [["startDate", range.start], ["endDate", range.end]] as const) {
    const [year, month, date] = day.split("-").map(Number);
    url.searchParams.set(`${prefix}.year`, String(year));
    url.searchParams.set(`${prefix}.month`, String(month));
    url.searchParams.set(`${prefix}.day`, String(date));
  }
  for (const dimension of options.dimensions) url.searchParams.append("dimensions", dimension);
  for (const metric of METRICS) url.searchParams.append("metrics", metric);
  if (options.domain) url.searchParams.append("filters", `DOMAIN_NAME==${options.domain}`);
  url.searchParams.append("orderBy", options.dimensions[0] === "DATE" ? "-DATE" : "-ESTIMATED_EARNINGS");
  url.searchParams.set("limit", String(options.limit));
  return url;
}

function cells(row: unknown): string[] {
  const values = record(row).cells;
  return Array.isArray(values) ? values.map(cell => text(record(cell).value)) : [];
}

function get(url: string, credentials: Readonly<Record<string, string>>, timeoutMs?: number): Promise<Record<string, unknown>> {
  return providerJson(url, { headers: googleHeaders(credentials, SERVICE), ...(timeoutMs ? { timeoutMs } : {}) });
}

const ADSENSE_GATEWAY = createDeclarativeGatewayActions({
  providerId: "googleadsense",
  providerName: SERVICE,
  requires: ["oauthToken"],
  resolveUrl: (_credentials, path) => providerUrl("https://adsense.googleapis.com", path),
  headers: credentials => googleHeaders(credentials, SERVICE),
  recipes: [
    "All routes are read-only (`adsense.readonly` scope). Example: `@googleadsense:api_read:/v2/accounts/pub-1234567890/sites select=sites[].{domain,state,autoAdsEnabled}`.",
    "Use `@googleadsense:report:<pub-…>` for timezone-aligned earnings tables, or `GET /v2/accounts/{account}/reports:generate` for custom metrics.",
  ],
  routes: [
    { method: "GET", pattern: "/v2/accounts", effect: "read", summary: "List AdSense accounts" },
    { method: "GET", pattern: "/v2/accounts/{account}", effect: "read", params: PUB_ID, summary: "Read one AdSense account" },
    { method: "GET", pattern: "/v2/accounts/{account}/sites", effect: "read", params: PUB_ID, summary: "List sites and Auto ads status" },
    { method: "GET", pattern: "/v2/accounts/{account}/adclients", effect: "read", params: PUB_ID, summary: "List ad clients (AFC)" },
    { method: "GET", pattern: "/v2/accounts/{account}/adclients/{adclient}/adunits", effect: "read", params: PUB_ID, summary: "List ad units for an ad client" },
    { method: "GET", pattern: "/v2/accounts/{account}/payments", effect: "read", params: PUB_ID, summary: "Read unpaid balance and past payments" },
    { method: "GET", pattern: "/v2/accounts/{account}/alerts", effect: "read", params: PUB_ID, summary: "List active AdSense alerts" },
    { method: "GET", pattern: "/v2/accounts/{account}/policyIssues", effect: "read", params: PUB_ID, summary: "List AdSense policy issues" },
    { method: "GET", pattern: "/v2/accounts/{account}/reports:generate", effect: "read", params: PUB_ID, summary: "Generate custom AdSense report" },
  ],
});

export const GOOGLE_ADSENSE_ACTIONS: Record<string, ConnectorAction> = {
  ...ADSENSE_GATEWAY,
  list_accounts: {
    effect: "read", requires: ["oauthToken"],
    parse: statement => statement.target === "*" && !statement.text.trim() ? {} : "use @googleadsense:list_accounts:*",
    async execute({ credentials }) {
      const result = await get(`${API}/accounts`, credentials);
      if (result.accounts !== undefined && !Array.isArray(result.accounts)) {
        throw new ProviderRequestError(502, "Google did not return an AdSense account list");
      }
      const accounts = ((result.accounts as unknown[] | undefined) ?? []).slice(0, MAX_ROWS);
      const lines = accounts.map(value => {
        const account = record(value);
        return [text(account.name), text(account.displayName), text(account.state), text(record(account.timeZone).id)].join("\t");
      });
      return { summary: "AdSense accounts (name, display name, state, time zone):\n" +
        quoteRetrievedText(lines.join("\n") || "(no AdSense accounts for the connected Google account)") };
    },
  },
  report: {
    effect: "read", requires: ["oauthToken"],
    parse(statement) {
      const account = adsenseAccount(statement.target);
      if (!account) return "name an account: pub-1234567890123456";
      const options = adsenseReportOptions(statement.text);
      return typeof options === "string" ? options : { account, options: JSON.stringify(options) };
    },
    async execute({ credentials }, input) {
      const options = JSON.parse(input.options!) as AdsenseReportOptions;
      const timeZone = record((await get(`${API}/${input.account}`, credentials)).timeZone).id;
      let range: { start: string; end: string };
      try { range = accountDays(String(timeZone), options.days, options.includeToday); }
      catch { throw new ProviderRequestError(502, "Google did not return the AdSense account time zone"); }
      const result = await get(adsenseReportUrl(input.account!, options, range).href, credentials);
      if (!Array.isArray(result.headers) || (result.rows !== undefined && !Array.isArray(result.rows))) {
        throw new ProviderRequestError(502, "Google did not return an AdSense report");
      }
      const headers = (result.headers as unknown[]).map(value => {
        const header = record(value);
        return header.currencyCode ? `${text(header.name)} (${text(header.currencyCode)})` : text(header.name);
      });
      const rows = ((result.rows as unknown[] | undefined) ?? []).map(row => cells(row).join("\t"));
      const totals = cells(result.totals);
      const lines = [headers.join("\t"), ...rows, ...(totals.length ? [`TOTAL\t${totals.filter(Boolean).join("\t")}`] : [])];
      return { summary: `AdSense ${options.domain ?? "earnings"} for ${input.account}, ${range.start} to ${range.end} in the account time zone ` +
        `(${text(timeZone)}${options.includeToday ? "; today's figures are estimates and keep changing" : ""}).` +
        (options.dimensions.includes("AD_UNIT_NAME") ? ` ${NO_AUTO_ADS_IN_UNIT_SPLIT}` : "") + "\n" +
        quoteRetrievedText(rows.length ? lines.join("\n") : "(no data for this range)") };
    },
  },
};

export async function verifyGoogleAdsense(credentials: Readonly<Record<string, string>>): Promise<void> {
  const result = await get(`${API}/accounts`, credentials);
  if (result.accounts !== undefined && !Array.isArray(result.accounts)) {
    throw new ProviderRequestError(502, "Google did not confirm AdSense access");
  }
}
