import {
  sentry_extract_exception_context,
  sentry_format_issue_list,
  sentry_format_project_list,
  sentry_is_group_id,
  sentry_parse_action,
  sentry_select_public_dsn,
  sentry_select_team,
  sentry_validate_created_project,
  sentry_validate_issue_event,
} from "#mbt/connectors_core";
import { shieldJson, unshieldValue } from "../../mbt-json";
import { createDeclarativeGatewayActions } from "../gateway";
import { providerJson, providerUrl, ProviderRequestError } from "../http";
import type { ConnectorAction } from "../provider";
import {
  isSentryInstallationGrant,
  sentryInstallationHasScope,
  sentryOrganization,
  validateSentryInstallationCredentials,
  verifySentryInstallation,
} from "../sentry-installation";
import { formatShieldedSummary } from "./common";
import { sentryEventMetadata, sentryExceptionMechanism, sentryIssueMetadata } from "./sentry-event-metadata";
import { taskContextExcerpt } from "./task-context";

const LIST_LIMIT = 25;

function api(credentials: Readonly<Record<string, string>>, path: string): URL {
  if (isSentryInstallationGrant(credentials)) validateSentryInstallationCredentials(credentials);
  return providerUrl(credentials.oauthToken ? "https://sentry.io" : credentials.baseUrl || "https://sentry.io", path);
}

function headers(credentials: Readonly<Record<string, string>>) {
  return { authorization: `Bearer ${credentials.oauthToken || credentials.authToken}` };
}

const SENTRY_REQUIRES = ["authToken|oauthToken", "organization|oauthOrganization"] as const;

function sentryAction(
  effect: "read" | "write",
  action: string,
  execute: ConnectorAction["execute"],
): ConnectorAction {
  return {
    effect,
    requires: [...SENTRY_REQUIRES],
    parse: (statement) => {
      const res = sentry_parse_action(action, statement.target, statement.text);
      return res.ok ? JSON.parse(res.payload_json) as Record<string, string> : res.error;
    },
    execute,
  };
}

async function groupId(credentials: Readonly<Record<string, string>>, issue: string): Promise<string> {
  if (sentry_is_group_id(issue)) return issue;
  const organization = encodeURIComponent(sentryOrganization(credentials));
  const resolved = await providerJson(api(credentials, `api/0/organizations/${organization}/shortids/${encodeURIComponent(issue)}/`),
    { headers: headers(credentials) });
  const id = String(resolved.groupId ?? "");
  if (!sentry_is_group_id(id)) throw new ProviderRequestError(502, "Sentry did not confirm the selected issue id");
  return id;
}

function collectExceptionMechanisms(entries: unknown): Record<string, string> {
  const map: Record<string, string> = {};
  if (!Array.isArray(entries)) return map;
  for (let ei = 0; ei < Math.min(entries.length, 20); ei++) {
    const entry = entries[ei] as { type?: unknown; data?: { values?: unknown } } | null;
    if (!entry || entry.type !== "exception" || !Array.isArray(entry.data?.values)) continue;
    for (let vi = 0; vi < Math.min(entry.data.values.length, 3); vi++) {
      const value = entry.data.values[vi];
      if (!value || typeof value !== "object" || Array.isArray(value)) continue;
      const mechanism = sentryExceptionMechanism(value as Record<string, unknown>);
      if (mechanism) map[`${ei}:${vi}`] = mechanism;
    }
  }
  return map;
}

async function readProjectPublicDsn(credentials: Readonly<Record<string, string>>, projectSlug: string): Promise<{ dsn: string; label?: string }> {
  const organization = encodeURIComponent(sentryOrganization(credentials));
  const keys = (await providerJson(api(credentials, `api/0/projects/${organization}/${encodeURIComponent(projectSlug)}/keys/`),
    { headers: headers(credentials) })).items;
  const allowHttp = !credentials.oauthToken && Boolean(credentials.baseUrl?.startsWith("http://"));
  const { json, shielded } = shieldJson(keys);
  const res = sentry_select_public_dsn(json, allowHttp, projectSlug);
  if (!res.ok) throw new ProviderRequestError(res.status, res.error);
  return unshieldValue(JSON.parse(res.payload_json) as { dsn: string; label?: string }, shielded);
}

const READ_ISSUE = sentryAction("read", "read_issue", async ({ credentials }, input) => {
  const id = await groupId(credentials, input.issue!);
  const endpoint = `api/0/organizations/${encodeURIComponent(sentryOrganization(credentials))}/issues/${id}/`;
  const issue = await providerJson(api(credentials, endpoint), { headers: headers(credentials) });
  if (issue.id !== id || typeof issue.title !== "string" || typeof issue.status !== "string" ||
      (input.issue !== id && issue.shortId !== input.issue)) {
    throw new ProviderRequestError(502, "Sentry did not confirm the selected issue");
  }
  const event = await providerJson(api(credentials, `${endpoint}events/latest/`), { headers: headers(credentials) });
  const ij = shieldJson(issue), ej = shieldJson(event);
  const valid = sentry_validate_issue_event(id, input.issue!, ij.json, ej.json);
  if (!valid.ok) throw new ProviderRequestError(valid.status, valid.error);
  const meta = unshieldValue(JSON.parse(valid.payload_json) as { headline: string; status: string; eventId: string; culprit?: string; platform?: string }, ij.shielded || ej.shielded);
  const entriesJson = shieldJson(event.entries);
  const mechJson = shieldJson(collectExceptionMechanisms(event.entries));
  const stackRes = sentry_extract_exception_context(entriesJson.json, mechJson.json);
  if (!stackRes.ok) throw new ProviderRequestError(stackRes.status, stackRes.error);
  const stack = unshieldValue(JSON.parse(stackRes.payload_json) as { lines: string[]; partial: boolean }, entriesJson.shielded || mechJson.shielded);
  const context = [meta.headline, meta.status, ...sentryIssueMetadata(issue), meta.culprit ?? "", meta.platform ?? "",
    meta.eventId, ...sentryEventMetadata(event), ...stack.lines].filter(Boolean).join("\n\n");
  return { summary: taskContextExcerpt("Sentry", context, false, stack.partial) + "\nRequest data, local variables, breadcrumbs and user profiles omitted." };
});

async function formatSentryItems(
  url: URL,
  credentials: Readonly<Record<string, string>>,
  format: (json: string) => { ok: boolean; status: number; error: string; payload_json: string },
) {
  return formatShieldedSummary((await providerJson(url, { headers: headers(credentials) })).items, format);
}

const LIST_ISSUES = sentryAction("read", "list_issues", async ({ credentials }, input) => {
  const organization = encodeURIComponent(sentryOrganization(credentials));
  const path = input.project === "*" ? `api/0/organizations/${organization}/issues/` : `api/0/projects/${organization}/${encodeURIComponent(input.project!)}/issues/`;
  const url = api(credentials, path);
  url.search = new URLSearchParams({ query: input.search!, sort: "freq", limit: String(LIST_LIMIT + 1), statsPeriod: "14d" }).toString();
  return formatSentryItems(url, credentials, json => sentry_format_issue_list(input.project!, input.search!, json));
});

function statusAction(status: "resolved" | "unresolved" | "ignored", verb: string): ConnectorAction {
  return sentryAction("write", verb, async ({ credentials }, input) => {
    const id = await groupId(credentials, input.issue!);
    const organization = encodeURIComponent(sentryOrganization(credentials));
    await providerJson(api(credentials, `api/0/organizations/${organization}/issues/${encodeURIComponent(id)}/`),
      { method: "PUT", headers: headers(credentials), json: { status } });
    return { summary: `Marked ${input.issue} ${status}` };
  });
}

const LIST_PROJECTS = sentryAction("read", "list_projects", async ({ credentials }) => {
  const orgSlug = sentryOrganization(credentials);
  return formatSentryItems(api(credentials, `api/0/organizations/${encodeURIComponent(orgSlug)}/projects/`), credentials, json => sentry_format_project_list(orgSlug, json));
});

const GET_DSN = sentryAction("read", "get_dsn", async ({ credentials }, input) => {
  const { dsn, label } = await readProjectPublicDsn(credentials, input.project!);
  return { summary: `Sentry public DSN for ${input.project}${label ? ` (${label})` : ""}: ${dsn}` };
});

const CREATE_PROJECT = sentryAction("write", "create_project", async ({ credentials }, input) => {
  if (isSentryInstallationGrant(credentials) && (!sentryInstallationHasScope(credentials, "project:write") || (!input.team && !sentryInstallationHasScope(credentials, "team:read")))) {
    throw new ProviderRequestError(403, "Sentry Public Integration needs Project: Read & Write (project:write) and Team: Read (team:read) to create projects; update the integration permissions in Sentry and reconnect.");
  }
  const orgSlug = sentryOrganization(credentials);
  const organization = encodeURIComponent(orgSlug);
  let team = input.team;
  if (!team) {
    const teams = (await providerJson(api(credentials, `api/0/organizations/${organization}/teams/`), { headers: headers(credentials) })).items;
    const selected = sentry_select_team(shieldJson(teams).json, orgSlug);
    if (!selected.ok) throw new ProviderRequestError(selected.status, selected.error);
    team = selected.payload_json;
  }
  let created: Record<string, unknown>;
  try {
    created = await providerJson(api(credentials, `api/0/teams/${organization}/${encodeURIComponent(team)}/projects/`), {
      method: "POST", headers: headers(credentials),
      json: { name: input.name || input.project!, slug: input.project!, ...(input.platform ? { platform: input.platform } : {}) },
    });
  } catch (error) {
    if (error instanceof ProviderRequestError && error.status === 409) {
      throw new ProviderRequestError(409, `Sentry project \`${input.project}\` already exists in ${orgSlug}; run \`@sentry:get_dsn:${input.project}\` to read its DSN.`);
    }
    throw error;
  }
  const { json, shielded } = shieldJson(created);
  const validated = sentry_validate_created_project(json, input.project!, input.name ?? "");
  if (!validated.ok) throw new ProviderRequestError(validated.status, validated.error);
  const { slug: createdSlug, name: createdName } = unshieldValue(JSON.parse(validated.payload_json) as { slug: string; name: string }, shielded);
  const { dsn } = await readProjectPublicDsn(credentials, createdSlug);
  return {
    summary: [
      `Created Sentry project \`${createdSlug}\` (${createdName}, team \`${team}\`${input.platform ? `, platform \`${input.platform}\`` : ""}) in ${orgSlug}.`,
      `Public DSN: ${dsn}`,
      `Organization-level Sentry webhook events cover \`${createdSlug}\` automatically.`,
    ].join("\n"),
  };
});

function guardSentryOrg(requiredScope?: string) {
  return ({ context, params }: { context: { credentials: Readonly<Record<string, string>> }; params: Readonly<Record<string, string>> }) => {
    const connectedOrg = sentryOrganization(context.credentials);
    if (params.org !== undefined && params.org !== connectedOrg) throw new ProviderRequestError(403, `Sentry gateway requests are restricted to organization "${connectedOrg}"`);
    if (requiredScope && isSentryInstallationGrant(context.credentials) && !sentryInstallationHasScope(context.credentials, requiredScope)) {
      throw new ProviderRequestError(403, `Sentry Public Integration grant lacks required scope "${requiredScope}"`);
    }
  };
}

const SENTRY_GATEWAY = createDeclarativeGatewayActions({
  providerId: "sentry", providerName: "Sentry",
  requires: ["authToken|oauthToken", "organization|oauthOrganization"],
  resolveUrl: (credentials, path) => api(credentials, path),
  headers: credentials => headers(credentials),
  omitOutputKey: key => /^(?:request|user|breadcrumbs|vars|contexts|dsn|secret)$/iu.test(key),
  recipes: [
    "Sentry endpoints require trailing slashes (`/`), and `{org}` must match the Space's connected Sentry organization slug.",
    "Event request payloads, local variables, user profiles, breadcrumbs, and DSN secrets are automatically stripped.",
  ],
  routes: [
    { method: "GET", pattern: "/api/0/organizations/{org}/projects/", effect: "read", guard: guardSentryOrg("project:read"), summary: "List Sentry projects in the connected organization" },
    { method: "GET", pattern: "/api/0/organizations/{org}/teams/", effect: "read", guard: guardSentryOrg("team:read"), summary: "List teams in the connected organization" },
    { method: "GET", pattern: "/api/0/organizations/{org}/issues/", effect: "read", guard: guardSentryOrg(), summary: "Query organization issues (`?query=is:unresolved&statsPeriod=14d`)" },
    { method: "GET", pattern: "/api/0/organizations/{org}/issues/{issue_id}/", effect: "read", guard: guardSentryOrg(), summary: "Read one Sentry issue by numeric group ID" },
    { method: "PUT", pattern: "/api/0/organizations/{org}/issues/{issue_id}/", effect: "write", guard: guardSentryOrg("event:write"), summary: "Update issue status/assignment (`{\"status\":\"resolved\"}`)" },
    { method: "GET", pattern: "/api/0/organizations/{org}/issues/{issue_id}/tags/", effect: "read", guard: guardSentryOrg(), summary: "Read tag distributions for an issue" },
    { method: "GET", pattern: "/api/0/organizations/{org}/releases/", effect: "read", guard: guardSentryOrg("project:read"), summary: "List releases in the connected organization" },
    { method: "GET", pattern: "/api/0/projects/{org}/{project}/issues/", effect: "read", guard: guardSentryOrg(), summary: "List issues for one project" },
    { method: "GET", pattern: "/api/0/projects/{org}/{project}/releases/", effect: "read", guard: guardSentryOrg("project:read"), summary: "List releases for one project" },
  ],
});

export const SENTRY_ACTIONS: Record<string, ConnectorAction> = {
  ...SENTRY_GATEWAY,
  read_issue: READ_ISSUE, list_issues: LIST_ISSUES, list_projects: LIST_PROJECTS,
  get_dsn: GET_DSN, create_project: CREATE_PROJECT,
  resolve: statusAction("resolved", "resolve"),
  unresolve: statusAction("unresolved", "unresolve"),
  ignore: statusAction("ignored", "ignore"),
};

export async function verifySentry(credentials: Readonly<Record<string, string>>): Promise<void> {
  if (isSentryInstallationGrant(credentials)) return verifySentryInstallation(credentials);
  const token = credentials.oauthToken || credentials.authToken;
  if (!token) return;
  const organizations = await providerJson(api(credentials, "api/0/organizations/"), { headers: headers(credentials) });
  if (!Array.isArray(organizations.items)) throw new ProviderRequestError(502, "Sentry did not return the authorized organization list");
}
