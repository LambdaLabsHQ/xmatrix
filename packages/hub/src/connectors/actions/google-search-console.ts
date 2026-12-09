import { record } from "../command-support";
import { createDeclarativeGatewayActions } from "../gateway";
import { describeGoogleError } from "../google-provider-error";
import { providerJson, ProviderRequestError, providerUrl } from "../http";
import type { ConnectorAction } from "../provider";
import { quoteRetrievedText } from "./common";
import { googleHeaders } from "./google-headers";
import { cell } from "./google-report";
import { searchAnalyticsOptions } from "./google-search-analytics";
import { GOOGLE_SEARCH_CONSOLE_SCHEMA_ACTION } from "./google-search-console-schema";
import { pageUrl, searchConsoleProperty, searchConsoleSite, searchConsoleSiteContains } from "./google-search-console-site";

const API = "https://www.googleapis.com/webmasters/v3";
const INSPECT = "https://searchconsole.googleapis.com/v1/urlInspection/index:inspect";
const VERIFICATION_SCOPE = "https://www.googleapis.com/auth/siteverification";
const MAX_LINES = 250;
const SITE_PARAM = { siteUrl: /^[^\s]{1,2000}$/u };
const SITEMAP_PARAMS = { siteUrl: /^[^\s]{1,2000}$/u, feedpath: /^https?:\/\/[^\s]{1,2000}$/u };
const VERIFY_ID = { id: /^[^\s]{1,2048}$/u };

function siteUrl(site: string, path = ""): string {
  return `${API}/sites/${encodeURIComponent(site)}${path}`;
}

function formatPlatformProperty(value: unknown): string | undefined {
  const platform = record(value);
  const parts = [typeof platform.platform === "string" ? cell(platform.platform) : "",
    typeof platform.handle === "string" ? cell(platform.handle) : ""].filter(Boolean);
  return parts.length ? parts.join(" ") : undefined;
}
function siteAndPage(statement: { target: string; text: string }, usage: string): Record<string, string> | string {
  const site = searchConsoleSite(statement.target);
  const page = pageUrl(statement.text.trim());
  return site && page && searchConsoleSiteContains(site, page) ? { site, page: page.href } : usage;
}

function requireVerificationScope({ context }: { context: { credentials: Readonly<Record<string, string>> } }): void {
  if (!new Set(context.credentials.oauthScopes?.split(/\s+/u)).has(VERIFICATION_SCOPE)) {
    throw new ProviderRequestError(403, "Reconnect Google Search Console to authorize site verification; existing Search Console actions still work");
  }
}

const GSC_GATEWAY = createDeclarativeGatewayActions({
  providerId: "googlesearchconsole",
  providerName: "Google Search Console",
  requires: ["oauthToken"],
  resolveUrl: (_credentials, path) => providerUrl("https://www.googleapis.com", path),
  headers: credentials => googleHeaders(credentials, "Google Search Console"),
  describeError: describeGoogleError,
  recipes: [
    "URL-encode property URLs and sitemap URLs in path segments (e.g. `sc-domain%3Aexample.com` or `https%3A%2F%2Fwww.example.com%2F`).",
    "Site Verification routes (`/siteVerification/v1/...`) require the `siteverification` OAuth scope on the connection.",
  ],
  routes: [
    { method: "GET", pattern: "/webmasters/v3/sites", effect: "read", summary: "List Search Console properties" },
    { method: "GET", pattern: "/webmasters/v3/sites/{siteUrl}", effect: "read", params: SITE_PARAM, summary: "Read one Search Console property" },
    { method: "PUT", pattern: "/webmasters/v3/sites/{siteUrl}", effect: "write", params: SITE_PARAM, allowMissingSnapshot: true, summary: "Add a Search Console property" },
    { method: "DELETE", pattern: "/webmasters/v3/sites/{siteUrl}", effect: "write", params: SITE_PARAM, summary: "Remove a Search Console property" },
    { method: "GET", pattern: "/webmasters/v3/sites/{siteUrl}/sitemaps", effect: "read", params: SITE_PARAM, summary: "List submitted sitemaps for a property" },
    { method: "GET", pattern: "/webmasters/v3/sites/{siteUrl}/sitemaps/{feedpath}", effect: "read", params: SITEMAP_PARAMS, summary: "Read one submitted sitemap" },
    { method: "PUT", pattern: "/webmasters/v3/sites/{siteUrl}/sitemaps/{feedpath}", effect: "write", params: SITEMAP_PARAMS, allowMissingSnapshot: true, summary: "Submit or resubmit a sitemap" },
    { method: "DELETE", pattern: "/webmasters/v3/sites/{siteUrl}/sitemaps/{feedpath}", effect: "write", params: SITEMAP_PARAMS, summary: "Remove a sitemap submission" },
    { method: "POST", pattern: "/webmasters/v3/sites/{siteUrl}/searchAnalytics/query", effect: "read", params: SITE_PARAM, summary: "Query raw Search Analytics rows" },
    { method: "POST", pattern: "/siteVerification/v1/token", effect: "read", guard: requireVerificationScope, summary: "Generate a DNS/HTML site verification token" },
    { method: "GET", pattern: "/siteVerification/v1/webResource", effect: "read", guard: requireVerificationScope, summary: "List verified site resources and owners" },
    { method: "POST", pattern: "/siteVerification/v1/webResource", effect: "write", snapshotPath: null, guard: requireVerificationScope, summary: "Verify site ownership (?verificationMethod=DNS_TXT|...)" },
    { method: "GET", pattern: "/siteVerification/v1/webResource/{id}", effect: "read", params: VERIFY_ID, guard: requireVerificationScope, summary: "Read one verified site resource" },
    { method: "PUT", pattern: "/siteVerification/v1/webResource/{id}", effect: "write", params: VERIFY_ID, guard: requireVerificationScope, summary: "Replace verified resource owner list" },
    { method: "DELETE", pattern: "/siteVerification/v1/webResource/{id}", effect: "write", params: VERIFY_ID, guard: requireVerificationScope, summary: "Unverify connected account ownership" },
  ],
});

export const GOOGLE_SEARCH_CONSOLE_ACTIONS: Record<string, ConnectorAction> = {
  ...GSC_GATEWAY,
  api_schema: GOOGLE_SEARCH_CONSOLE_SCHEMA_ACTION,
  list_sites: {
    effect: "read", requires: ["oauthToken"],
    parse: statement => statement.target === "*" && !statement.text.trim() ? {} : "use @googlesearchconsole:list_sites:*",
    async execute({ credentials }) {
      const result = await providerJson(`${API}/sites`, { describeError: describeGoogleError, headers: googleHeaders(credentials, "Google Search Console") });
      if (result.siteEntry !== undefined && !Array.isArray(result.siteEntry)) {
        throw new ProviderRequestError(502, "Google did not return a Search Console site list");
      }
      const entries = (result.siteEntry as unknown[] | undefined) ?? [];
      const lines = entries.slice(0, MAX_LINES).map(value => {
        const entry = record(value);
        const platform = formatPlatformProperty(entry.platformProperty);
        return platform ? `${cell(entry.siteUrl)}\t${cell(entry.permissionLevel)}\t${platform}`
          : `${cell(entry.siteUrl)}\t${cell(entry.permissionLevel)}`;
      });
      return { summary: `Search Console properties (${entries.length}${entries.length > MAX_LINES ? `; first ${MAX_LINES} shown` : ""}):\n` +
        quoteRetrievedText(lines.join("\n") || "(no properties for the connected Google account)") };
    },
  },
  query: {
    effect: "read", requires: ["oauthToken"],
    parse(statement) {
      const site = searchConsoleProperty(statement.target);
      if (!site) return "name a property: sc-domain:example.com, https://www.example.com/, or sc-creator-profile:...";
      const options = searchAnalyticsOptions(statement.text);
      return typeof options === "string" ? options : { site, options: JSON.stringify(options) };
    },
    async execute({ credentials }, input) {
      const options = JSON.parse(input.options!) as Exclude<ReturnType<typeof searchAnalyticsOptions>, string>;
      const result = await providerJson(siteUrl(input.site!, "/searchAnalytics/query"), { method: "POST",
        describeError: describeGoogleError, headers: googleHeaders(credentials, "Google Search Console"), json: options });
      if (result.rows !== undefined && !Array.isArray(result.rows)) {
        throw new ProviderRequestError(502, "Google did not return Search Analytics rows");
      }
      const rows = (result.rows as unknown[] | undefined) ?? [];
      const dimensions = Array.isArray(options.dimensions) ? options.dimensions : [];
      const lines = [[...dimensions, "clicks", "impressions", "ctr", "position"].join("\t"),
        ...rows.slice(0, options.rowLimit).map(value => {
          const row = record(value);
          const keys = Array.isArray(row.keys) ? row.keys.map(cell) : [];
          const position = typeof row.position === "number" ? row.position.toFixed(1) : "-";
          return [...keys, Number(row.clicks ?? 0), Number(row.impressions ?? 0),
            `${(Number(row.ctr ?? 0) * 100).toFixed(2)}%`, position].join("\t");
        })];
      const typeLabel = typeof options.type === "string" ? options.type : "web";
      const scopeLabel = typeof options.scope === "string" ? `, scope=${options.scope}` : "";
      const dataStateLabel = typeof options.dataState === "string" ? options.dataState : "final";
      return { summary: `Search performance for ${input.site} (${typeLabel}${scopeLabel}, ${options.startDate} to ${options.endDate} Pacific Time; ` +
        `by ${dimensions.join(", ") || "total"}; dataState=${dataStateLabel}):\n` +
        `Next startRow: ${(options.startRow ?? 0) + rows.length}; returned ${rows.length} rows; Google returns top rows, not a complete export.\n` +
        quoteRetrievedText(JSON.stringify({ responseAggregationType: result.responseAggregationType, metadata: result.metadata }) + "\n" +
          (rows.length ? lines.join("\n") : "(no data for this range)"), 16_000) };
    },
  },
  inspect_url: {
    effect: "read", requires: ["oauthToken"],
    parse(statement) {
      const [page = "", language, ...extra] = statement.text.trim().split(/\s+/u);
      const input = siteAndPage({ ...statement, text: page }, "name a property and a page inside it: <property> <page url>");
      if (typeof input === "string") return input;
      if (extra.length || (language !== undefined && !/^language=[a-z]{2,3}(?:-[a-z0-9]{2,8}){0,3}$/iu.test(language))) {
        return "optional language is language=<BCP-47 code>, for example language=en-US";
      }
      return { ...input, ...(language ? { languageCode: language.slice(9) } : {}) };
    },
    async execute({ credentials }, input) {
      const result = await providerJson(INSPECT, { method: "POST", describeError: describeGoogleError, headers: googleHeaders(credentials, "Google Search Console"),
        json: { inspectionUrl: input.page, siteUrl: input.site, ...(input.languageCode ? { languageCode: input.languageCode } : {}) } });
      const status = record(record(result.inspectionResult).indexStatusResult);
      if (typeof status.verdict !== "string") throw new ProviderRequestError(502, "Google did not return an index status");
      const fields = ["verdict", "coverageState", "indexingState", "robotsTxtState", "pageFetchState", "lastCrawlTime",
        "crawledAs", "googleCanonical", "userCanonical"];
      const lines = fields.filter(field => status[field] !== undefined).map(field => `${field}: ${cell(status[field])}`);
      return { summary: `URL inspection for ${input.page} in ${input.site}:\n` + quoteRetrievedText(lines.join("\n") +
        "\nFull inspection (including rich results and referring URLs):\n" + JSON.stringify(result.inspectionResult), 16_000) };
    },
  },
  submit_sitemap: {
    effect: "write", requires: ["oauthToken"],
    parse: statement => siteAndPage(statement, "name a property and a sitemap URL inside it: <property> <sitemap url>"),
    async execute({ credentials }, input) {
      await providerJson(siteUrl(input.site!, `/sitemaps/${encodeURIComponent(input.page!)}`), { method: "PUT",
        describeError: describeGoogleError, headers: googleHeaders(credentials, "Google Search Console") });
      return { summary: `Submitted sitemap ${input.page} to ${input.site}; Google fetches it asynchronously.` };
    },
  },
};

export async function verifyGoogleSearchConsole(credentials: Readonly<Record<string, string>>): Promise<void> {
  const result = await providerJson(`${API}/sites`, { describeError: describeGoogleError, headers: googleHeaders(credentials, "Google Search Console") });
  if (result.siteEntry !== undefined && !Array.isArray(result.siteEntry)) {
    throw new ProviderRequestError(502, "Google did not confirm Search Console access");
  }
}

export { searchConsoleProperty, searchConsoleSite } from "./google-search-console-site";
export { searchAnalyticsOptions } from "./google-search-analytics";
