import { providerJson, ProviderRequestError } from "../http";
import { record } from "../record";
import type { ConnectorAction } from "../provider";
import type { ProviderEgress } from "../provider-egress";
import { cell } from "./google-report";
import { pageUrl } from "./google-search-console-site";
import { quoteRetrievedText } from "./common";

const BING = "https://ssl.bing.com";
const API_PATH = "/webmaster/api.svc/json";
const INDEXNOW = "https://api.indexnow.org/indexnow";
const MAX_ROWS = 50, MAX_URLS = 100;

function bingAuth(credentials: Readonly<Record<string, string>>): { token: string } | { key: string } {
  const token = credentials.oauthToken?.trim();
  if (token) {
    if (token.length > 4096 || /[\s"\\]/u.test(token)) throw new ProviderRequestError(401, "Sign in to Bing Webmaster Tools again");
    return { token };
  }
  const key = credentials.apiKey?.trim();
  if (!key || key.length > 200 || !/^[A-Za-z0-9]+$/u.test(key)) {
    throw new ProviderRequestError(401, "Sign in to Bing Webmaster Tools or save an API key first");
  }
  return { key };
}

const describeError = (payload: Record<string, unknown>) =>
  typeof payload.Message === "string" ? payload.Message.replace(/^ERROR!+\s*/u, "") : undefined;

async function bing(credentials: Readonly<Record<string, string>>, egress: ProviderEgress | undefined, method: string,
  query: Record<string, string> = {}, json?: unknown): Promise<unknown> {
  const auth = bingAuth(credentials), url = new URL(`${API_PATH}/${method}`, egress?.origin ?? BING);
  if (!egress && "key" in auth) url.searchParams.set("apikey", auth.key);
  for (const [k, v] of Object.entries(query)) url.searchParams.set(k, v);
  const headers: Record<string, string> = {};
  if ("token" in auth) headers[egress ? "x-bing-authorization" : "authorization"] = `Bearer ${auth.token}`;
  else if (egress) headers["x-bing-apikey"] = auth.key;
  if (egress) headers.authorization = `Bearer ${egress.token}`;
  return (await providerJson(url, { ...(json === undefined ? {} : { method: "POST", json }), headers, describeError })).d;
}

export function bingSite(target: string): string | undefined {
  const url = pageUrl(target);
  return url && !url.search && url.pathname.endsWith("/") && url.href === target ? target : undefined;
}

const bingDate = (value: unknown): string => {
  const m = String(value ?? "").match(/^\/Date\((-?\d{1,15})(?:[+-]\d{4})?\)\/$/u);
  return m ? new Date(Number(m[1])).toISOString().slice(0, 10) : cell(value);
};

const rows = (value: unknown, what: string): Record<string, unknown>[] => {
  if (value == null) return [];
  if (!Array.isArray(value)) throw new ProviderRequestError(502, `Bing did not return ${what}`);
  return value.map(record);
};

export function siteUrls(statement: { target: string; text: string }): Record<string, string> | string {
  const usage = `name a site and up to ${MAX_URLS} of its URLs: <https://example.com/> <https://example.com/page> …`;
  const site = bingSite(statement.target), words = statement.text.trim().split(/\s+/u).filter(Boolean);
  if (!site || !words.length || words.length > MAX_URLS) return usage;
  const host = new URL(site).hostname, urls = words.map(pageUrl);
  if (urls.some(u => !u || u.hostname !== host || !u.href.startsWith(site))) return usage;
  return { site, urls: JSON.stringify([...new Set(urls.map(u => u!.href))]) };
}

const siteOnly = (s: { target: string; text: string }) => {
  const site = bingSite(s.target);
  return site && !s.text.trim() ? { site } : "name a site exactly as Bing lists it: https://example.com/";
};
const table = (header: string, lines: string[], empty: string) => quoteRetrievedText(lines.length ? [header, ...lines].join("\n") : empty);
const bingAction = (effect: ConnectorAction["effect"], parse: ConnectorAction["parse"], execute: ConnectorAction["execute"]): ConnectorAction =>
  ({ effect, requires: ["oauthToken|apiKey"], parse, execute });

export const BING_WEBMASTER_ACTIONS: Record<string, ConnectorAction> = {
  list_sites: bingAction("read",
    s => s.target === "*" && !s.text.trim() ? {} : "use @bingwebmaster:list_sites:*",
    async ({ credentials, egress }) => {
      const lines = rows(await bing(credentials, egress, "GetUserSites"), "a site list").slice(0, 250)
        .map(s => [cell(s.Url), s.IsVerified === true ? "verified" : "not verified"].join("\t"));
      return { summary: "Bing Webmaster sites:\n" + table("site\tverification", lines, "(no sites for this account)") };
    }),
  traffic: bingAction("read", siteOnly, async ({ credentials, egress }, input) => {
    const lines = rows(await bing(credentials, egress, "GetRankAndTrafficStats", { siteUrl: input.site! }), "traffic statistics")
      .map(d => ({ date: bingDate(d.Date), clicks: Number(d.Clicks ?? 0), impressions: Number(d.Impressions ?? 0) }))
      .sort((a, b) => b.date.localeCompare(a.date)).slice(0, 30)
      .map(d => [d.date, d.clicks, d.impressions].join("\t"));
    return { summary: `Bing search traffic for ${input.site} (newest 30 days Bing reports):\n`
      + table("date\tclicks\timpressions", lines, "(no traffic data)") };
  }),
  ...Object.fromEntries((["queries", "pages"] as const).map(kind => [kind, bingAction("read", siteOnly, async ({ credentials, egress }, input) => {
    const stats = rows(await bing(credentials, egress, kind === "queries" ? "GetQueryStats" : "GetPageStats", { siteUrl: input.site! }), `${kind} statistics`);
    const lines = stats.sort((a, b) => Number(b.Clicks ?? 0) - Number(a.Clicks ?? 0)).slice(0, MAX_ROWS)
      .map(r => [cell(r.Query), Number(r.Clicks ?? 0), Number(r.Impressions ?? 0),
        Number(r.AvgClickPosition ?? 0) > 0 ? Number(r.AvgClickPosition).toFixed(1) : "-",
        Number(r.AvgImpressionPosition ?? 0) > 0 ? Number(r.AvgImpressionPosition).toFixed(1) : "-"].join("\t"));
    return {
      summary: `Top Bing ${kind} for ${input.site} by clicks (Bing's recent reporting window):\n`
        + table(`${kind === "queries" ? "query" : "page"}\tclicks\timpressions\tavg click position\tavg impression position`, lines, "(no data)"),
    };
  })])),
  crawl_stats: bingAction("read", siteOnly, async ({ credentials, egress }, input) => {
    const fields = ["CrawledPages", "InIndex", "CrawlErrors", "Code4xx", "Code5xx", "BlockedByRobotsTxt", "ConnectionTimeout", "DnsFailures"];
    const lines = rows(await bing(credentials, egress, "GetCrawlStats", { siteUrl: input.site! }), "crawl statistics")
      .map(day => ({ date: bingDate(day.Date), day })).sort((a, b) => b.date.localeCompare(a.date)).slice(0, 14)
      .map(({ date, day }) => [date, ...fields.map(f => Number(day[f] ?? 0))].join("\t"));
    return { summary: `Bing crawl statistics for ${input.site} (newest 14 days):\n` + table(["date", ...fields].join("\t"), lines, "(no crawl data)") };
  }),
  submit_urls: bingAction("write", siteUrls, async ({ credentials, egress }, input) => {
    const urls = JSON.parse(input.urls!) as string[];
    await bing(credentials, egress, "SubmitUrlBatch", {}, { siteUrl: input.site, urlList: urls });
    const quota = record(await bing(credentials, egress, "GetUrlSubmissionQuota", { siteUrl: input.site! }));
    return {
      summary: `Submitted ${urls.length} URL(s) of ${input.site} to Bing; Bing crawls them asynchronously. `
        + `Remaining quota today: ${cell(quota.DailyQuota ?? "?")}, this month: ${cell(quota.MonthlyQuota ?? "?")}.`,
    };
  }),
  submit_sitemap: bingAction("write", statement => {
    const parsed = siteUrls(statement);
    const urls = typeof parsed !== "string" ? JSON.parse(parsed.urls!) as string[] : [];
    return typeof parsed !== "string" && urls.length === 1
      ? { site: parsed.site!, feed: urls[0]! }
      : "name a site and one sitemap URL inside it: <https://example.com/> <https://example.com/sitemap.xml>";
  }, async ({ credentials, egress }, input) => {
    await bing(credentials, egress, "SubmitFeed", {}, { siteUrl: input.site, feedUrl: input.feed });
    return { summary: `Submitted sitemap ${input.feed} to Bing for ${input.site}; Bing fetches it asynchronously.` };
  }),
  indexnow: {
    effect: "write", requires: ["indexNowKey"], parse: siteUrls,
    async execute({ credentials }, input) {
      const key = credentials.indexNowKey?.trim();
      if (!key || !/^[A-Za-z0-9-]{8,128}$/u.test(key)) throw new ProviderRequestError(401, "Save the site's IndexNow key (8-128 letters, digits or dashes) first");
      const urls = JSON.parse(input.urls!) as string[], host = new URL(input.site!).hostname;
      await providerJson(INDEXNOW, { method: "POST", json: { host, key, keyLocation: `${new URL(input.site!).origin}/${key}.txt`, urlList: urls } });
      return { summary: `Sent ${urls.length} URL(s) of ${host} to IndexNow (Bing, Yandex, Naver, Seznam and other `
        + `participating engines). Engines fetch the key file to confirm ownership, then crawl at their own pace.` };
    },
  },
};

export async function verifyBingWebmaster(credentials: Readonly<Record<string, string>>, _meter?: unknown, egress?: ProviderEgress): Promise<void> {
  if (!credentials.apiKey && !credentials.oauthToken) return;
  rows(await bing(credentials, egress, "GetUserSites"), "a site list for this account");
}

export async function bingConnectedAccount(credentials: Readonly<Record<string, string>>, egress?: ProviderEgress): Promise<string | undefined> {
  if (!credentials.apiKey && !credentials.oauthToken) return undefined;
  const verified = rows(await bing(credentials, egress, "GetUserSites"), "a site list for this account").filter(s => s.IsVerified === true).length;
  return `${verified} verified site${verified === 1 ? "" : "s"}`;
}
