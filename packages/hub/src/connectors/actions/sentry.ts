import { createDeclarativeGatewayActions, gatewayRoutes } from "../gateway";
import { providerJson, providerUrl, ProviderRequestError } from "../http";
import type { ConnectorAction } from "../provider";
import {
  isSentryInstallationGrant, sentryInstallationHasScope, sentryOrganization,
  validateSentryInstallationCredentials, verifySentryInstallation,
} from "../sentry-installation";
import { asRecord, makeAction } from "./common";
import { sentryEventMetadata, sentryExceptionMechanism, sentryIssueMetadata } from "./sentry-event-metadata";
import { taskContextExcerpt } from "./task-context";

const SHORT_ID = /^[A-Za-z0-9][A-Za-z0-9_-]{0,60}$/u;
const GROUP_ID = /^[1-9][0-9]{0,31}$/u;
const PROJECT_SLUG = /^[a-z0-9][a-z0-9_-]{0,99}$/u;
const PLATFORM_SLUG = /^[a-z0-9][a-z0-9_-]{0,63}$/u;
const PROJECT_NAME = /^[^\p{Cc}]{1,64}$/u;
const SEARCH = /^[^\p{Cc}]{1,300}$/u;
const LIST_LIMIT = 25, PROJECT_LIST_LIMIT = 50;
const SENTRY_REQUIRES = ["authToken|oauthToken", "organization|oauthOrganization"] as const;

type Creds = Readonly<Record<string, string>>;

function api(credentials: Creds, path: string): URL {
  if (isSentryInstallationGrant(credentials)) validateSentryInstallationCredentials(credentials);
  return providerUrl(credentials.oauthToken ? "https://sentry.io" : credentials.baseUrl || "https://sentry.io", path);
}

const headers = (credentials: Creds) => ({ authorization: `Bearer ${credentials.oauthToken || credentials.authToken}` });
const sentryJson = (credentials: Creds, path: string | URL, init: Parameters<typeof providerJson>[1] = {}) =>
  providerJson(typeof path === "string" ? api(credentials, path) : path, { ...init, headers: headers(credentials) });
const orgPath = (credentials: Creds, suffix: string) =>
  `api/0/organizations/${encodeURIComponent(sentryOrganization(credentials))}/${suffix}`;

async function groupId(credentials: Creds, issue: string): Promise<string> {
  if (GROUP_ID.test(issue)) return issue;
  const id = String((await sentryJson(credentials, orgPath(credentials, `shortids/${encodeURIComponent(issue)}/`))).groupId ?? "");
  if (!GROUP_ID.test(id)) throw new ProviderRequestError(502, "Sentry did not confirm the selected issue id");
  return id;
}

const fieldString = (value: unknown): string | undefined =>
  typeof value === "string" ? value : typeof asRecord(value)[""] === "string" ? (asRecord(value)[""] as string) : undefined;

function generatedLocation(value: unknown): string | undefined {
  if (typeof value !== "string" || value.length > 2048 || /[\s\p{Cc}]/u.test(value)) return undefined;
  try {
    const url = new URL(value);
    if (!["http:", "https:", "app:"].includes(url.protocol) || url.username || url.password) return undefined;
    url.search = "";
    url.hash = "";
    return url.href;
  } catch {
    return /^[A-Za-z0-9_./@+-]{1,512}$/u.test(value) ? value : undefined;
  }
}

function formatFrame(prefix: string, parts: string[], frame: Record<string, unknown>): string | undefined {
  if (!parts.length) return undefined;
  const line = frame.lineNo ?? frame.lineno, col = frame.colNo ?? frame.colno;
  if (Number.isSafeInteger(line)) parts.push(`line ${line}`);
  if (Number.isSafeInteger(col)) parts.push(`column ${col}`);
  return `${prefix}: ${parts.join(" · ")}`;
}

function exceptionContext(entries: unknown): { lines: string[]; partial: boolean } {
  if (!Array.isArray(entries)) throw new ProviderRequestError(502, "Sentry did not confirm event entries");
  const lines: string[] = [];
  let partial = entries.length > 20, exceptions = 0;
  for (const entry of entries.slice(0, 20)) {
    if (!entry || entry.type !== "exception") continue;
    const values = entry.data?.values;
    if (!Array.isArray(values)) {
      partial = true;
      continue;
    }
    partial ||= values.length > 3 - exceptions;
    for (const value of values.slice(0, 3 - exceptions)) {
      if (!value || typeof value !== "object" || Array.isArray(value)) continue;
      const type = fieldString(value.type), message = fieldString(value.value);
      const mapped = Array.isArray(value.stacktrace?.frames) ? value.stacktrace.frames : [];
      const raw = Array.isArray(value.rawStacktrace?.frames) ? value.rawStacktrace.frames : [];
      const frames = mapped.length ? mapped : raw;
      if (!type && !message && !frames.length) continue;
      exceptions++;
      const headline = [type, message].filter(Boolean).join(": ");
      lines.push(`Exception ${exceptions}${headline ? `: ${headline}` : ""}`);
      const mechanism = sentryExceptionMechanism(value);
      if (mechanism) lines.push(mechanism);
      partial ||= frames.length > 20;
      const callers = frames.slice(0, -20).filter((f: unknown) => {
        const fn = asRecord(f).filename;
        return typeof fn === "string" && /(?:^|\/)src\//u.test(fn) && !fn.includes("node_modules/");
      }).slice(-8);
      for (const f of [...callers, ...frames.slice(-20)]) {
        if (!f || typeof f !== "object") continue;
        const frame = f as Record<string, unknown>;
        const parts = mapped.length
          ? [frame.module, frame.function, frame.filename].filter((v): v is string => typeof v === "string")
          : [generatedLocation(frame.filename ?? frame.absPath)].filter((v): v is string => v !== undefined);
        const formatted = formatFrame("Frame", parts, frame);
        if (formatted) lines.push(formatted);
      }
      if (mapped.length) {
        partial ||= raw.length > 8;
        for (const f of raw.slice(-8)) {
          const loc = generatedLocation(f?.filename ?? f?.absPath);
          const formatted = loc ? formatFrame("Generated frame", [loc], asRecord(f)) : undefined;
          if (formatted) lines.push(formatted);
        }
      }
    }
    if (exceptions === 3) {
      partial ||= entries.indexOf(entry) < entries.length - 1;
      break;
    }
  }
  return { lines, partial };
}

function issueLine(issue: unknown): string | undefined {
  if (!issue || typeof issue !== "object" || Array.isArray(issue)) return undefined;
  const rec = issue as Record<string, unknown>;
  const field = (name: string) => typeof rec[name] === "string" ? (rec[name] as string).replace(/\s+/gu, " ").trim() : undefined;
  const shortId = field("shortId"), title = field("title"), count = field("count");
  if (!shortId || !SHORT_ID.test(shortId) || !title) return undefined;
  return [
    `${shortId}: ${title.slice(0, 200)}`, field("level"), field("status"),
    count && /^\d+$/u.test(count) ? `${count} events` : undefined,
    Number.isSafeInteger(rec.userCount) ? `${rec.userCount} users` : undefined,
    field("firstSeen") ? `first seen ${field("firstSeen")}` : undefined,
    field("lastSeen") ? `last seen ${field("lastSeen")}` : undefined,
  ].filter(Boolean).join(" · ");
}

function validPublicDsn(value: unknown, allowHttp: boolean): string | undefined {
  if (typeof value !== "string" || value.length > 512 || /[\s\p{Cc}]/u.test(value)) return undefined;
  try {
    const parsed = new URL(value);
    if ((parsed.protocol !== "https:" && !(allowHttp && parsed.protocol === "http:"))
      || !/^[a-f0-9]{16,128}$/iu.test(parsed.username) || parsed.password
      || !/^\/[1-9][0-9]{0,31}$/u.test(parsed.pathname) || parsed.search || parsed.hash) return undefined;
    return parsed.href;
  } catch { return undefined; }
}

async function readProjectPublicDsn(credentials: Creds, projectSlug: string): Promise<{ dsn: string; label?: string }> {
  const org = encodeURIComponent(sentryOrganization(credentials));
  const keys = (await sentryJson(credentials, `api/0/projects/${org}/${encodeURIComponent(projectSlug)}/keys/`)).items;
  if (!Array.isArray(keys)) throw new ProviderRequestError(502, "Sentry did not return project client keys");
  const allowHttp = !credentials.oauthToken && Boolean(credentials.baseUrl?.startsWith("http://"));
  for (const key of keys) {
    if (!key || typeof key !== "object" || Array.isArray(key)) continue;
    const rec = key as Record<string, unknown>;
    if (rec.isActive === false) continue;
    const publicDsn = validPublicDsn(asRecord(rec.dsn).public, allowHttp);
    if (!publicDsn) continue;
    const label = typeof rec.label === "string" && PROJECT_NAME.test(rec.label.trim()) ? rec.label.trim() : undefined;
    return { dsn: publicDsn, ...(label ? { label } : {}) };
  }
  throw new ProviderRequestError(502, `Sentry did not return an active public DSN for project ${projectSlug}`);
}

function parseCreateProjectArgs(text: string): { platform?: string; team?: string; name?: string } | string {
  const usage = "use @sentry:create_project:<slug> [platform=<slug>] [team=<slug>] [name=<display name>]", trimmed = text.trim();
  if (!trimmed) return {};
  const result: { platform?: string; team?: string; name?: string } = {};
  let consumed = 0;
  for (const match of trimmed.matchAll(/(platform|team|name)=(?:"([^"]+)"|'([^']+)'|(\S+))/gu)) {
    const start = match.index ?? 0;
    if (trimmed.slice(consumed, start).trim()) return usage;
    consumed = start + match[0].length;
    const key = match[1] as "platform" | "team" | "name", val = (match[2] ?? match[3] ?? match[4] ?? "").trim();
    if (result[key] !== undefined || !val) return usage;
    if (key === "name") {
      if (!PROJECT_NAME.test(val)) return usage;
      result.name = val;
    } else {
      const lower = val.toLowerCase();
      if (!(key === "platform" ? PLATFORM_SLUG : PROJECT_SLUG).test(lower)) return usage;
      result[key] = lower;
    }
  }
  return trimmed.slice(consumed).trim() ? usage : result;
}

const statusAction = (status: "resolved" | "unresolved" | "ignored", verb: string): ConnectorAction =>
  makeAction("write", SENTRY_REQUIRES,
    (s) => SHORT_ID.test(s.target) ? { issue: s.target.toUpperCase() } : `name an issue: @sentry:${verb}:WEB-1A`,
    async ({ credentials }, input) => {
      const id = await groupId(credentials, input.issue!);
      await sentryJson(credentials, orgPath(credentials, `issues/${encodeURIComponent(id)}/`), { method: "PUT", json: { status } });
      return { summary: `Marked ${input.issue} ${status}` };
    });

function guardSentryOrg(requiredScope?: string) {
  return ({ context, params }: { context: { credentials: Creds }; params: Readonly<Record<string, string>> }) => {
    const connectedOrg = sentryOrganization(context.credentials);
    if (params.org !== undefined && params.org !== connectedOrg) {
      throw new ProviderRequestError(403, `Sentry gateway requests are restricted to organization "${connectedOrg}"`);
    }
    if (requiredScope && isSentryInstallationGrant(context.credentials) && !sentryInstallationHasScope(context.credentials, requiredScope)) {
      throw new ProviderRequestError(403, `Sentry Public Integration grant lacks required scope "${requiredScope}"`);
    }
  };
}

const SENTRY_GATEWAY = createDeclarativeGatewayActions({
  providerId: "sentry",
  providerName: "Sentry",
  requires: SENTRY_REQUIRES,
  resolveUrl: (credentials, path) => api(credentials, path),
  headers,
  omitOutputKey: (key) => /^(?:request|user|breadcrumbs|vars|contexts|dsn|secret)$/iu.test(key),
  recipes: [
    "Sentry endpoints require trailing slashes (`/`), and `{org}` must match the Space's connected Sentry organization slug.",
    "Event request payloads, local variables, user profiles, breadcrumbs, and DSN secrets are automatically stripped.",
  ],
  routes: gatewayRoutes([
    ["/api/0/organizations/{org}/projects/", "List Sentry projects in the connected organization", { guard: guardSentryOrg("project:read") }],
    ["/api/0/organizations/{org}/teams/", "List teams in the connected organization", { guard: guardSentryOrg("team:read") }],
    ["/api/0/organizations/{org}/issues/", "Query organization issues (`?query=is:unresolved&statsPeriod=14d`)"],
    ["/api/0/organizations/{org}/issues/{issue_id}/", "Read one Sentry issue by numeric group ID"],
    ["PUT", "/api/0/organizations/{org}/issues/{issue_id}/", "write",
      'Update issue status/assignment (`{"status":"resolved"}`)', { guard: guardSentryOrg("event:write") }],
    ["/api/0/organizations/{org}/issues/{issue_id}/tags/", "Read tag distributions for an issue"],
    ["/api/0/organizations/{org}/releases/", "List releases in the connected organization", { guard: guardSentryOrg("project:read") }],
    ["/api/0/projects/{org}/{project}/issues/", "List issues for one project"],
    ["/api/0/projects/{org}/{project}/releases/", "List releases for one project", { guard: guardSentryOrg("project:read") }],
  ], { guard: guardSentryOrg() }),
});

function formatSentryList(
  items: unknown, limit: number, kind: string,
  mapItem: (item: unknown) => string | undefined, header: (total: number) => string, empty: string,
): { summary: string } {
  if (!Array.isArray(items)) throw new ProviderRequestError(502, `Sentry did not return a${kind.startsWith("i") ? "n" : ""} ${kind} list`);
  const shown = items.slice(0, limit), lines = shown.map(mapItem).filter((l): l is string => l !== undefined);
  if (lines.length !== shown.length) {
    throw new ProviderRequestError(502, `Sentry returned ${shown.length - lines.length} unreadable ${kind}(s) of ${shown.length}`);
  }
  return { summary: lines.length ? [header(items.length), ...lines.map((l) => `- ${l}`)].join("\n") : empty };
}

export const SENTRY_ACTIONS: Record<string, ConnectorAction> = {
  ...SENTRY_GATEWAY,
  read_issue: makeAction("read", SENTRY_REQUIRES,
    (s) => SHORT_ID.test(s.target) && !s.text.trim() && (!/^\d+$/u.test(s.target) || GROUP_ID.test(s.target))
      ? { issue: s.target.toUpperCase() } : "name one issue: @sentry:read_issue:WEB-1A",
    async ({ credentials }, input) => {
      const id = await groupId(credentials, input.issue!), endpoint = orgPath(credentials, `issues/${id}/`);
      const issue = await sentryJson(credentials, endpoint);
      if (issue.id !== id || typeof issue.title !== "string" || typeof issue.status !== "string"
        || (input.issue !== id && issue.shortId !== input.issue)) {
        throw new ProviderRequestError(502, "Sentry did not confirm the selected issue");
      }
      const event = await sentryJson(credentials, `${endpoint}events/latest/`);
      if (event.groupID !== id || typeof event.eventID !== "string" || !/^[a-f0-9]{32}$/iu.test(event.eventID)) {
        throw new ProviderRequestError(502, "Sentry did not confirm the issue event");
      }
      const stack = exceptionContext(event.entries);
      const context = [
        `Issue ${issue.shortId || id}: ${issue.title}`, `Status: ${issue.status}`, ...sentryIssueMetadata(issue),
        typeof issue.culprit === "string" ? `Culprit: ${issue.culprit}` : "",
        typeof event.platform === "string" ? `Platform: ${event.platform}` : "",
        `Latest event: ${event.eventID}`, ...sentryEventMetadata(event), ...stack.lines,
      ].filter(Boolean).join("\n\n");
      return {
        summary: `${taskContextExcerpt("Sentry", context, false, stack.partial)}\n`
          + "Request data, local variables, breadcrumbs and user profiles omitted.",
      };
    }),
  list_issues: makeAction("read", SENTRY_REQUIRES,
    (s) => {
      const project = s.target.toLowerCase(), search = s.text.trim();
      return (project === "*" || PROJECT_SLUG.test(project)) && SEARCH.test(search)
        ? { project, search }
        : "name a project (or *) and one line of Sentry search: @sentry:list_issues:web firstRelease:xmatrix-v1.2.3";
    },
    async ({ credentials }, input) => {
      const org = encodeURIComponent(sentryOrganization(credentials));
      const url = api(credentials, input.project === "*"
        ? `api/0/organizations/${org}/issues/` : `api/0/projects/${org}/${encodeURIComponent(input.project!)}/issues/`);
      url.search = new URLSearchParams({ query: input.search!, sort: "freq", limit: String(LIST_LIMIT + 1), statsPeriod: "14d" }).toString();
      const scope = input.project === "*" ? "all projects" : input.project;
      return formatSentryList(
        (await sentryJson(credentials, url)).items, LIST_LIMIT, "issue", issueLine,
        (total) => `Sentry issues in ${scope} matching \`${input.search}\` `
          + `(last 14 days, most frequent first${total > LIST_LIMIT ? `, first ${LIST_LIMIT}` : ""}):`,
        `No Sentry issue in ${scope} matches \`${input.search}\` (last 14 days).`,
      );
    }),
  list_projects: makeAction("read", SENTRY_REQUIRES,
    (s) => s.target.trim() === "*" && !s.text.trim() ? {} : "use * to list projects: @sentry:list_projects:*",
    async ({ credentials }) => {
      const orgSlug = sentryOrganization(credentials);
      return formatSentryList(
        (await sentryJson(credentials, orgPath(credentials, "projects/"))).items,
        PROJECT_LIST_LIMIT, "project",
        (item) => {
          const rec = asRecord(item);
          const slug = typeof rec.slug === "string" ? rec.slug.trim().toLowerCase() : "";
          const name = typeof rec.name === "string" ? rec.name.replace(/\s+/gu, " ").trim() : "";
          if (!PROJECT_SLUG.test(slug) || !name) return undefined;
          const platform = typeof rec.platform === "string" && PLATFORM_SLUG.test(rec.platform.trim()) ? rec.platform.trim() : undefined;
          return [slug, name.slice(0, 80), platform].filter(Boolean).join(" · ");
        },
        (total) => `Sentry projects in ${orgSlug}${total > PROJECT_LIST_LIMIT ? ` (first ${PROJECT_LIST_LIMIT} of ${total})` : ""}:`,
        "No Sentry projects exist in this organization.",
      );
    }),
  get_dsn: makeAction("read", SENTRY_REQUIRES,
    (s) => {
      const project = s.target.trim().toLowerCase();
      return PROJECT_SLUG.test(project) && !s.text.trim() ? { project } : "name one project slug: @sentry:get_dsn:billing-api";
    },
    async ({ credentials }, input) => {
      const { dsn, label } = await readProjectPublicDsn(credentials, input.project!);
      return { summary: `Sentry public DSN for ${input.project}${label ? ` (${label})` : ""}: ${dsn}` };
    }),
  create_project: makeAction("write", SENTRY_REQUIRES,
    (s) => {
      const project = s.target.trim().toLowerCase();
      if (!PROJECT_SLUG.test(project)) return "name a valid project slug: @sentry:create_project:billing-api [platform=rust] [team=<slug>]";
      const parsed = parseCreateProjectArgs(s.text);
      return typeof parsed === "string" ? parsed : { project, ...parsed };
    },
    async ({ credentials }, input) => {
      if (isSentryInstallationGrant(credentials)
        && (!sentryInstallationHasScope(credentials, "project:write") || (!input.team && !sentryInstallationHasScope(credentials, "team:read")))) {
        throw new ProviderRequestError(
          403,
          "Sentry Public Integration needs Project: Read & Write (project:write) and Team: Read (team:read) to create projects; "
            + "update the integration permissions in Sentry and reconnect.",
        );
      }
      const orgSlug = sentryOrganization(credentials), org = encodeURIComponent(orgSlug);
      let team = input.team;
      if (!team) {
        const teams = (await sentryJson(credentials, orgPath(credentials, "teams/"))).items;
        if (!Array.isArray(teams)) throw new ProviderRequestError(502, "Sentry did not return organization teams");
        const slugs = teams.map((item) => {
          const slug = asRecord(item).slug;
          return typeof slug === "string" ? slug.trim().toLowerCase() : "";
        }).filter((slug) => PROJECT_SLUG.test(slug));
        if (!slugs.length) throw new ProviderRequestError(400, `No Sentry team found in ${orgSlug}; specify team=<slug>.`);
        if (slugs.length > 1) {
          throw new ProviderRequestError(
            400, `Organization ${orgSlug} has multiple Sentry teams; specify team=<slug> (available: ${slugs.slice(0, 10).join(", ")}).`,
          );
        }
        team = slugs[0]!;
      }
      let created: Record<string, unknown>;
      try {
        created = await sentryJson(credentials, `api/0/teams/${org}/${encodeURIComponent(team)}/projects/`, {
          method: "POST",
          json: { name: input.name || input.project!, slug: input.project!, ...(input.platform ? { platform: input.platform } : {}) },
        });
      } catch (error) {
        if (error instanceof ProviderRequestError && error.status === 409) {
          throw new ProviderRequestError(
            409, `Sentry project \`${input.project}\` already exists in ${orgSlug}; run \`@sentry:get_dsn:${input.project}\` to read its DSN.`,
          );
        }
        throw error;
      }
      const createdSlug = typeof created.slug === "string" ? created.slug.trim().toLowerCase() : "";
      if (!PROJECT_SLUG.test(createdSlug) || createdSlug !== input.project) {
        throw new ProviderRequestError(502, "Sentry did not confirm the created project slug");
      }
      const createdName = typeof created.name === "string" && created.name.trim() ? created.name.trim() : input.name || createdSlug;
      const { dsn } = await readProjectPublicDsn(credentials, createdSlug);
      return {
        summary: [
          `Created Sentry project \`${createdSlug}\` (${createdName}, team \`${team}\``
            + `${input.platform ? `, platform \`${input.platform}\`` : ""}) in ${orgSlug}.`,
          `Public DSN: ${dsn}`,
          `Organization-level Sentry webhook events cover \`${createdSlug}\` automatically.`,
        ].join("\n"),
      };
    }),
  resolve: statusAction("resolved", "resolve"),
  unresolve: statusAction("unresolved", "unresolve"),
  ignore: statusAction("ignored", "ignore"),
};

export async function verifySentry(credentials: Creds): Promise<void> {
  if (isSentryInstallationGrant(credentials)) return verifySentryInstallation(credentials);
  if (!(credentials.oauthToken || credentials.authToken)) return;
  if (!Array.isArray((await sentryJson(credentials, "api/0/organizations/")).items)) {
    throw new ProviderRequestError(502, "Sentry did not return the authorized organization list");
  }
}
