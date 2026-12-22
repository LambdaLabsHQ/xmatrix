import { makeAction } from "./common";
import { cell, quotedReport } from "./google-report";
import { pageUrl } from "./google-search-console-site";
import type { ConnectorAction } from "../provider";
import { providerJson, ProviderRequestError } from "../http";
import { record } from "../record";

const API = "https://api.webmaster.yandex.net/v4", MAX_ROWS = 50;
const HOST = /^(https?):((?=.{1,253}:)(?:[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?\.)+[a-z0-9-]{2,63}):(\d{1,5})$/u;
const describeError = (payload: Record<string, unknown>) =>
  [payload.error_code, payload.error_message].filter(v => typeof v === "string").join(": ") || undefined;

function yandex(credentials: Readonly<Record<string, string>>, path: string, json?: unknown): Promise<Record<string, unknown>> {
  const token = credentials.token?.trim();
  if (!token || token.length > 512 || !/^[A-Za-z0-9._-]+$/u.test(token)) throw new ProviderRequestError(401, "Save a Yandex OAuth token first");
  return providerJson(`${API}${path}`, { headers: { authorization: `OAuth ${token}` }, describeError,
    ...(json === undefined ? {} : { method: "POST", json }) });
}

async function userPath(credentials: Readonly<Record<string, string>>): Promise<string> {
  const id = (await yandex(credentials, "/user")).user_id;
  if (!Number.isSafeInteger(id) || Number(id) <= 0) throw new ProviderRequestError(502, "Yandex did not return the token's user");
  return `/user/${id}`;
}

export const yandexHost = (target: string): string | undefined => {
  const match = target.match(HOST);
  return match && Number(match[3]) <= 65_535 ? target : undefined;
};

const hostOnly = (s: { target: string; text: string }): Record<string, string> | string => {
  const host = yandexHost(s.target);
  return host && !s.text.trim() ? { host } : "name a host as Yandex lists it: https:example.com:443";
};

export const YANDEX_WEBMASTER_ACTIONS: Record<string, ConnectorAction> = {
  list_hosts: makeAction("read", ["token"], s => s.target === "*" && !s.text.trim() ? {} : "use @yandexwebmaster:list_hosts:*", async ({ credentials }) => {
    const result = await yandex(credentials, `${await userPath(credentials)}/hosts`);
    if (!Array.isArray(result.hosts)) throw new ProviderRequestError(502, "Yandex did not return a host list");
    const lines = result.hosts.slice(0, 250).map(v => {
      const host = record(v);
      return [cell(host.host_id), cell(host.ascii_host_url), host.verified === true ? "verified" : "not verified",
        host.main_mirror ? `mirror of ${cell(record(host.main_mirror).host_id)}` : ""].join("\t");
    });
    return quotedReport("Yandex Webmaster hosts (host id, address, verification):", lines.join("\n") || "(no hosts for this Yandex account)");
  }),
  summary: makeAction("read", ["token"], hostOnly, async ({ credentials }, input) => {
    const result = await yandex(credentials, `${await userPath(credentials)}/hosts/${encodeURIComponent(input.host!)}/summary`);
    if (result.searchable_pages_count === undefined && result.sqi === undefined) throw new ProviderRequestError(502, "Yandex did not return a host summary");
    const problems = record(result.site_problems);
    return quotedReport(`Yandex summary for ${input.host}:`, [
      `site quality index (SQI): ${cell(result.sqi)}`, `pages in search: ${cell(result.searchable_pages_count)}`,
        `excluded pages: ${cell(result.excluded_pages_count)}`,
      `problems: ${["FATAL", "CRITICAL", "POSSIBLE_PROBLEM", "RECOMMENDATION"].map(l => `${l.toLowerCase()} ${Number(problems[l] ?? 0)}`).join(", ")}`,
    ].join("\n"));
  }),
  queries: makeAction("read", ["token"], hostOnly, async ({ credentials }, input) => {
    const indicators = ["TOTAL_SHOWS", "TOTAL_CLICKS", "AVG_SHOW_POSITION", "AVG_CLICK_POSITION"];
    const query = new URLSearchParams({ order_by: "TOTAL_CLICKS", limit: String(MAX_ROWS) });
    for (const indicator of indicators) query.append("query_indicator", indicator);
    const result = await yandex(credentials, `${await userPath(credentials)}/hosts/${encodeURIComponent(input.host!)}/search-queries/popular?${query}`);
    if (!Array.isArray(result.queries)) throw new ProviderRequestError(502, "Yandex did not return search queries");
    const lines = result.queries.map(v => {
      const row = record(v), numbers = record(row.indicators);
      return [cell(row.query_text), ...indicators.map(name => {
        const num = numbers[name] == null ? NaN : Number(numbers[name]);
        return Number.isFinite(num) ? (name.startsWith("AVG") ? num.toFixed(1) : String(num)) : "-";
      })].join("\t");
    });
    return quotedReport(`Top Yandex queries for ${input.host} by clicks, ${cell(result.date_from)} to ${cell(result.date_to)}:`,
      lines.length ? ["query\tshows\tclicks\tavg show position\tavg click position", ...lines].join("\n") : "(no data)");
  }),
  recrawl: makeAction("write", ["token"], statement => {
    const host = yandexHost(statement.target)?.match(HOST), page = pageUrl(statement.text.trim());
    return host && page && page.protocol === `${host[1]}:` && page.hostname === host[2] && (page.port || (host[1] === "https" ? "443" : "80")) === host[3]
      ? { host: statement.target, page: page.href } : "name a host and one page inside it: <https:example.com:443> <https://example.com/page>";
  }, async ({ credentials }, input) => {
    const result = await yandex(credentials, `${await userPath(credentials)}/hosts/${encodeURIComponent(input.host!)}/recrawl/queue`, { url: input.page });
    return { summary: `Queued ${input.page} for Yandex `
      + `recrawl${result.quota_remainder !== undefined ? `; ${cell(result.quota_remainder)} recrawls left today` : ""}.` };
  }),
};

export async function verifyYandexWebmaster(credentials: Readonly<Record<string, string>>): Promise<void> {
  await userPath(credentials);
}
