import { createDeclarativeGatewayActions } from "../gateway";
import { providerJson, providerUrl, ProviderRequestError } from "../http";
import type { ConnectorAction } from "../provider";
import { parseIssueComment, requireText } from "./common";
import { JIRA_READ_ISSUE } from "./jira-read";

const ISSUE = /^[A-Za-z][A-Za-z0-9_]{0,19}-\d{1,9}$/u;

/* OAuth (3LO) calls go through api.atlassian.com for the connected site;
   an API token calls the site directly with Basic auth. */
function api(credentials: Readonly<Record<string, string>>, path: string): URL {
  if (credentials.oauthToken && credentials.cloudId) {
    return providerUrl(`https://api.atlassian.com/ex/jira/${encodeURIComponent(credentials.cloudId)}/`, `rest/api/3/${path}`);
  }
  return providerUrl(credentials.siteUrl!, `rest/api/3/${path}`);
}

function headers(credentials: Readonly<Record<string, string>>) {
  return credentials.oauthToken && credentials.cloudId ? { authorization: `Bearer ${credentials.oauthToken}` }
    : { authorization: `Basic ${btoa(`${credentials.email}:${credentials.apiToken}`)}` };
}

/* Jira Cloud v3 takes rich text as Atlassian Document Format. */
function document(text: string) {
  return { type: "doc", version: 1, content: text.split(/\n{2,}/u).map((paragraph) => ({
    type: "paragraph", content: [{ type: "text", text: paragraph }] })) };
}

const REQUIRES = ["siteUrl", "email|oauthToken", "apiToken|cloudId"] as const;

function canonicalJiraOrigin(value: unknown): string {
  let url: URL;
  try { url = new URL(String(value)); } catch { throw new ProviderRequestError(400, "Invalid Jira Cloud siteUrl"); }
  if (url.protocol !== "https:" || !/^[a-z0-9][a-z0-9-]*\.atlassian\.net$/u.test(url.hostname) ||
      url.port || url.username || url.password || url.search || url.hash || url.pathname !== "/") {
    throw new ProviderRequestError(400, "Jira siteUrl must be a canonical https://<tenant>.atlassian.net root URL");
  }
  return url.origin;
}

function scrubJiraMentions(value: unknown): unknown {
  if (typeof value === "string") return value.replace(/\[~[^\]\r\n]*\]/gu, "@user");
  if (Array.isArray(value)) return value.map(scrubJiraMentions);
  if (value && typeof value === "object") {
    return Object.fromEntries(Object.entries(value).map(([k, v]) => [k, scrubJiraMentions(v)]));
  }
  return value;
}

const JIRA_PERSONAL_DATA_KEYS =
  /^(?:author|reporter|assignee|creator|updateAuthor|lead|actors|accountId|emailAddress|displayName|avatarUrls|renderedFields|votes|watches|worklog|attachment)$/iu;

const JIRA_GATEWAY = createDeclarativeGatewayActions({
  providerId: "jira",
  providerName: "Jira",
  requires: ["apiToken|oauthToken"],
  omitOutputKey: key => JIRA_PERSONAL_DATA_KEYS.test(key),
  transformOutput: scrubJiraMentions,
  recipes: [
    "Atlassian Personal Data fields (`author`, `reporter`, `assignee`, `accountId`, `emailAddress`, `displayName`, `avatarUrls`) are stripped from all outputs.",
    "Search issues via `POST:/rest/api/3/search/jql` with `{\"jql\":\"project = ENG ORDER BY updated DESC\",\"fields\":[\"summary\",\"status\",\"priority\"]}`.",
  ],
  async send({ context, method, path, query, body }) {
    const { credentials } = context;
    const neededScope = method === "GET" || path === "/rest/api/3/search/jql" ? "read:jira-work" : "write:jira-work";
    let base: string;
    let authorization: string;
    if (credentials.oauthToken) {
      if (!credentials.cloudId || !/^[A-Za-z0-9-]{1,128}$/u.test(credentials.cloudId)) {
        throw new ProviderRequestError(400, "Jira OAuth cloudId is missing; reconnect Jira");
      }
      authorization = `Bearer ${credentials.oauthToken}`;
      const resources = await providerJson("https://api.atlassian.com/oauth/token/accessible-resources", { headers: { authorization } });
      const sites = Array.isArray(resources.items)
        ? (resources.items as Record<string, unknown>[]).filter(s => s && typeof s === "object" && s.id === credentials.cloudId)
        : [];
      if (sites.length !== 1 || !Array.isArray(sites[0]!.scopes) || !sites[0]!.scopes.includes(neededScope)) {
        throw new ProviderRequestError(403, `Jira did not grant ${neededScope} for the connected site`);
      }
      canonicalJiraOrigin(sites[0]!.url);
      base = `https://api.atlassian.com/ex/jira/${encodeURIComponent(credentials.cloudId)}/`;
    } else {
      if (!credentials.email || !credentials.apiToken) throw new ProviderRequestError(401, "Connect Jira in Apps first");
      base = `${canonicalJiraOrigin(credentials.siteUrl)}/`;
      authorization = `Basic ${btoa(`${credentials.email}:${credentials.apiToken}`)}`;
    }
    const url = providerUrl(base, path.replace(/^\//u, ""));
    for (const [k, v] of query) url.searchParams.append(k, v);
    return providerJson(url, { method, headers: { authorization }, ...(body !== undefined ? { json: body } : {}) });
  },
  routes: [
    { method: "POST", pattern: "/rest/api/3/search/jql", effect: "read", summary: "Search issues with JQL (`{\"jql\":\"...\",\"fields\":[\"summary\",\"status\"]}`)" },
    { method: "GET", pattern: "/rest/api/3/project", effect: "read", summary: "List accessible Jira projects" },
    { method: "GET", pattern: "/rest/api/3/project/{key}", effect: "read", summary: "Read one Jira project" },
    { method: "GET", pattern: "/rest/api/3/issue/{key}", effect: "read", summary: "Read one Jira issue (non-PII fields)" },
    { method: "POST", pattern: "/rest/api/3/issue", effect: "write", snapshotPath: null, summary: "Create a Jira issue" },
    { method: "PUT", pattern: "/rest/api/3/issue/{key}", effect: "write", summary: "Update Jira issue fields" },
    { method: "GET", pattern: "/rest/api/3/issue/{key}/comment", effect: "read", summary: "List issue comments (author profiles omitted)" },
    { method: "POST", pattern: "/rest/api/3/issue/{key}/comment", effect: "write", snapshotPath: null, summary: "Add an ADF comment to an issue" },
    { method: "GET", pattern: "/rest/api/3/issue/{key}/transitions", effect: "read", summary: "List available workflow transitions for an issue" },
    { method: "POST", pattern: "/rest/api/3/issue/{key}/transitions", effect: "write", snapshotPath: "/rest/api/3/issue/{key}", summary: "Transition an issue to a new workflow status" },
  ],
});

export const JIRA_ACTIONS: Record<string, ConnectorAction> = {
  ...JIRA_GATEWAY,
  read_issue: JIRA_READ_ISSUE,
  comment: {
    effect: "write",
    requires: REQUIRES,
    parse(statement) {
      return parseIssueComment(statement, ISSUE, "@jira:comment:ENG-9 <text>");
    },
    async execute({ credentials }, input) {
      await providerJson(api(credentials, `issue/${encodeURIComponent(input.issue!)}/comment`), {
        method: "POST", headers: headers(credentials), json: { body: document(input.text!) } });
      return { summary: `Commented on ${input.issue}`,
        url: providerUrl(credentials.siteUrl!, `browse/${encodeURIComponent(input.issue!)}`).toString() };
    },
  },
  transition: {
    effect: "write",
    requires: REQUIRES,
    parse(statement) {
      if (!ISSUE.test(statement.target)) return "name an issue: @jira:transition:ENG-9 Done";
      const status = requireText(statement);
      return status ? { issue: statement.target.toUpperCase(), status: status.split("\n")[0]!.trim() }
        : "write the status to move to after the issue";
    },
    async execute({ credentials }, input) {
      const available = await providerJson(api(credentials, `issue/${encodeURIComponent(input.issue!)}/transitions`),
        { headers: headers(credentials) });
      const transitions = Array.isArray(available.transitions) ? available.transitions as Record<string, unknown>[] : [];
      const wanted = input.status!.toLowerCase();
      const transition = transitions.find((candidate) => String(candidate.name).toLowerCase() === wanted ||
        String((candidate.to as Record<string, unknown> | undefined)?.name ?? "").toLowerCase() === wanted);
      if (!transition) {
        throw new ProviderRequestError(400, `No "${input.status}" transition; available: ${
          transitions.map((candidate) => String(candidate.name)).slice(0, 10).join(", ") || "none"}`);
      }
      await providerJson(api(credentials, `issue/${encodeURIComponent(input.issue!)}/transitions`), {
        method: "POST", headers: headers(credentials), json: { transition: { id: String(transition.id) } } });
      return { summary: `Moved ${input.issue} to ${String(transition.name)}` };
    },
  },
};


/** OAuth checks the actual granted site without fetching Atlassian account profiles. */
export async function verifyJira(credentials: Readonly<Record<string, string>>): Promise<void> {
  if (credentials.oauthToken) {
    const resources = await providerJson("https://api.atlassian.com/oauth/token/accessible-resources", {
      headers: { authorization: `Bearer ${credentials.oauthToken}` },
    });
    const sites = Array.isArray(resources.items) ? resources.items as Record<string, unknown>[] : [];
    if (!credentials.cloudId || !sites.some((site) => site.id === credentials.cloudId)) {
      throw new ProviderRequestError(403, "Jira did not grant access to the connected site");
    }
  } else if (credentials.apiToken) {
    if (!credentials.email || !credentials.siteUrl) {
      throw new ProviderRequestError(400, "Jira API token checks require the account email and site URL");
    }
    const user = await providerJson(api(credentials, "myself"), { headers: headers(credentials) });
    if (typeof user.accountId !== "string" || !user.accountId) {
      throw new ProviderRequestError(401, "Jira did not authenticate the API credential");
    }
  }
}
