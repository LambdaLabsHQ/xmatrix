import { record } from "../record";
import { createDeclarativeGatewayActions, gatewayRoutes } from "../gateway";
import { describeGoogleError } from "../google-provider-error";
import { ProviderRequestError, providerUrl } from "../http";
import type { ConnectorAction } from "../provider";
import { googleHeaders, googleJson } from "./google-headers";
import { cell, googleAction, googleListArray, quotedReport, starReadAction } from "./google-report";
import { searchAnalyticsOptions } from "./google-search-analytics";
import { GOOGLE_SEARCH_CONSOLE_SCHEMA_ACTION } from "./google-search-console-schema";
import { pageUrl, searchConsoleProperty, searchConsoleSite, searchConsoleSiteContains } from "./google-search-console-site";

const API = "https://www.googleapis.com/webmasters/v3", INSPECT = "https://searchconsole.googleapis.com/v1/urlInspection/index:inspect";
const VERIFICATION_SCOPE = "https://www.googleapis.com/auth/siteverification", SERVICE = "Google Search Console", MAX_LINES = 250;
const SITE_PARAM = { siteUrl: /^[^\s]{1,2000}$/u };
const SITEMAP_PARAMS = { siteUrl: /^[^\s]{1,2000}$/u, feedpath: /^https?:\/\/[^\s]{1,2000}$/u };
const VERIFY_ID = { id: /^[^\s]{1,2048}$/u };

const siteUrl = (site: string, path = "") => `${API}/sites/${encodeURIComponent(site)}${path}`;
const gscJson = (url: string, credentials: Readonly<Record<string, string>>, init?: { method?: "POST" | "PUT"; json?: unknown }) =>
  googleJson(credentials, SERVICE, url, { ...init, googleError: true });

function siteAndPage(statement: { target: string; text: string }, usage: string): Record<string, string> | string {
  const site = searchConsoleSite(statement.target), page = pageUrl(statement.text.trim());
  return site && page && searchConsoleSiteContains(site, page) ? { site, page: page.href } : usage;
}

function requireVerificationScope({ context }: { context: { credentials: Readonly<Record<string, string>> } }): void {
  if (!new Set(context.credentials.oauthScopes?.split(/\s+/u)).has(VERIFICATION_SCOPE)) {
    throw new ProviderRequestError(403, "Reconnect Google Search Console to authorize site verification; existing Search Console actions still work");
  }
}

const GSC_GATEWAY = createDeclarativeGatewayActions({
  providerId: "googlesearchconsole", providerName: SERVICE, requires: ["oauthToken"],
  resolveUrl: (_credentials, path) => providerUrl("https://www.googleapis.com", path),
  headers: credentials => googleHeaders(credentials, SERVICE),
  describeError: describeGoogleError,
  recipes: [
    "URL-encode property URLs and sitemap URLs in path segments (e.g. `sc-domain%3Aexample.com` or `https%3A%2F%2Fwww.example.com%2F`).",
    "Site Verification routes (`/siteVerification/v1/...`) require the `siteverification` OAuth scope on the connection.",
  ],
  routes: gatewayRoutes([
    ["/webmasters/v3/sites", "List Search Console properties"],
    ["/webmasters/v3/sites/{siteUrl}", "Read one Search Console property", { params: SITE_PARAM }],
    ["PUT", "/webmasters/v3/sites/{siteUrl}", "write", "Add a Search Console property", { params: SITE_PARAM, allowMissingSnapshot: true }],
    ["DELETE", "/webmasters/v3/sites/{siteUrl}", "write", "Remove a Search Console property", { params: SITE_PARAM }],
    ["/webmasters/v3/sites/{siteUrl}/sitemaps", "List submitted sitemaps for a property", { params: SITE_PARAM }],
    ["/webmasters/v3/sites/{siteUrl}/sitemaps/{feedpath}", "Read one submitted sitemap", { params: SITEMAP_PARAMS }],
    ["PUT", "/webmasters/v3/sites/{siteUrl}/sitemaps/{feedpath}", "write", "Submit or resubmit a sitemap",
      { params: SITEMAP_PARAMS, allowMissingSnapshot: true }],
    ["DELETE", "/webmasters/v3/sites/{siteUrl}/sitemaps/{feedpath}", "write", "Remove a sitemap submission", { params: SITEMAP_PARAMS }],
    ["POST", "/webmasters/v3/sites/{siteUrl}/searchAnalytics/query", "read", "Query raw Search Analytics rows", { params: SITE_PARAM }],
    ["POST", "/siteVerification/v1/token", "read", "Generate a DNS/HTML site verification token", { guard: requireVerificationScope }],
    ["/siteVerification/v1/webResource", "List verified site resources and owners", { guard: requireVerificationScope }],
    ["POST", "/siteVerification/v1/webResource", "write", "Verify site ownership (?verificationMethod=DNS_TXT|...)",
      { snapshotPath: null, guard: requireVerificationScope }],
    ["/siteVerification/v1/webResource/{id}", "Read one verified site resource", { params: VERIFY_ID, guard: requireVerificationScope }],
    ["PUT", "/siteVerification/v1/webResource/{id}", "write", "Replace verified resource owner list", { params: VERIFY_ID, guard: requireVerificationScope }],
    ["DELETE", "/siteVerification/v1/webResource/{id}", "write", "Unverify connected account ownership",
      { params: VERIFY_ID, guard: requireVerificationScope }],
  ]),
});

export const GOOGLE_SEARCH_CONSOLE_ACTIONS: Record<string, ConnectorAction> = {
  ...GSC_GATEWAY,
  api_schema: GOOGLE_SEARCH_CONSOLE_SCHEMA_ACTION,
  list_sites: starReadAction("use @googlesearchconsole:list_sites:*", async ({ credentials }) => {
    const entries = googleListArray((await gscJson(`${API}/sites`, credentials)).siteEntry, "Google did not return a Search Console site list");
    const lines = entries.slice(0, MAX_LINES).map(entry => {
      const p = record(entry.platformProperty);
      const platform = [typeof p.platform === "string" ? cell(p.platform) : "", typeof p.handle === "string" ? cell(p.handle) : ""].filter(Boolean).join(" ");
      return [cell(entry.siteUrl), cell(entry.permissionLevel), ...(platform ? [platform] : [])].join("\t");
    });
    return quotedReport(
      `Search Console properties (${entries.length}${entries.length > MAX_LINES ? `; first ${MAX_LINES} shown` : ""}):`,
      lines.join("\n") || "(no properties for the connected Google account)",
    );
  }),
  query: googleAction("read", statement => {
    const site = searchConsoleProperty(statement.target);
    if (!site) return "name a property: sc-domain:example.com, https://www.example.com/, or sc-creator-profile:...";
    const options = searchAnalyticsOptions(statement.text);
    return typeof options === "string" ? options : { site, options: JSON.stringify(options) };
  }, async ({ credentials }, input) => {
    const options = JSON.parse(input.options!) as Exclude<ReturnType<typeof searchAnalyticsOptions>, string>;
    const result = await gscJson(siteUrl(input.site!, "/searchAnalytics/query"), credentials, { method: "POST", json: options });
    const rows = googleListArray(result.rows, "Google did not return Search Analytics rows");
    const dimensions = Array.isArray(options.dimensions) ? options.dimensions : [];
    const lines = [[...dimensions, "clicks", "impressions", "ctr", "position"].join("\t"),
      ...rows.slice(0, options.rowLimit).map(row => [
        ...(Array.isArray(row.keys) ? row.keys.map(cell) : []), Number(row.clicks ?? 0), Number(row.impressions ?? 0),
        `${(Number(row.ctr ?? 0) * 100).toFixed(2)}%`, typeof row.position === "number" ? row.position.toFixed(1) : "-",
      ].join("\t"))];
    const typeLabel = typeof options.type === "string" ? options.type : "web";
    const scopeLabel = typeof options.scope === "string" ? `, scope=${options.scope}` : "";
    const dataStateLabel = typeof options.dataState === "string" ? options.dataState : "final";
    return quotedReport(
      `Search performance for ${input.site} (${typeLabel}${scopeLabel}, ${options.startDate} to ${options.endDate} Pacific Time; `
        + `by ${dimensions.join(", ") || "total"}; dataState=${dataStateLabel}):\n`
        + `Next startRow: ${(options.startRow ?? 0) + rows.length}; returned ${rows.length} rows; Google returns top rows, not a complete export.`,
      `${JSON.stringify({ responseAggregationType: result.responseAggregationType, metadata: result.metadata })}\n${rows.length ? lines.join("\n") : "(no "
        + "data for this range)"}`,
      16_000,
    );
  }),
  inspect_url: googleAction("read", statement => {
    const [page = "", language, ...extra] = statement.text.trim().split(/\s+/u);
    const input = siteAndPage({ ...statement, text: page }, "name a property and a page inside it: <property> <page url>");
    if (typeof input === "string") return input;
    if (extra.length || (language !== undefined && !/^language=[a-z]{2,3}(?:-[a-z0-9]{2,8}){0,3}$/iu.test(language))) {
      return "optional language is language=<BCP-47 code>, for example language=en-US";
    }
    return { ...input, ...(language ? { languageCode: language.slice(9) } : {}) };
  }, async ({ credentials }, input) => {
    const result = await gscJson(INSPECT, credentials, {
      method: "POST",
      json: { inspectionUrl: input.page, siteUrl: input.site, ...(input.languageCode ? { languageCode: input.languageCode } : {}) },
    });
    const status = record(record(result.inspectionResult).indexStatusResult);
    if (typeof status.verdict !== "string") throw new ProviderRequestError(502, "Google did not return an index status");
    const fields = ["verdict", "coverageState", "indexingState", "robotsTxtState", "pageFetchState", "lastCrawlTime",
      "crawledAs", "googleCanonical", "userCanonical"];
    const lines = fields.filter(f => status[f] !== undefined).map(f => `${f}: ${cell(status[f])}`);
    return quotedReport(
      `URL inspection for ${input.page} in ${input.site}:`,
      `${lines.join("\n")}\nFull inspection (including rich results and referring URLs):\n${JSON.stringify(result.inspectionResult)}`,
      16_000,
    );
  }),
  submit_sitemap: googleAction("write",
    statement => siteAndPage(statement, "name a property and a sitemap URL inside it: <property> <sitemap url>"),
    async ({ credentials }, input) => {
      await gscJson(siteUrl(input.site!, `/sitemaps/${encodeURIComponent(input.page!)}`), credentials, { method: "PUT" });
      return { summary: `Submitted sitemap ${input.page} to ${input.site}; Google fetches it asynchronously.` };
    }),
};

export async function verifyGoogleSearchConsole(credentials: Readonly<Record<string, string>>): Promise<void> {
  googleListArray((await gscJson(`${API}/sites`, credentials)).siteEntry, "Google did not confirm Search Console access");
}

export { searchConsoleProperty, searchConsoleSite } from "./google-search-console-site";
export { searchAnalyticsOptions } from "./google-search-analytics";
