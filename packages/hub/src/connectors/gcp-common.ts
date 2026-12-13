import { providerJson, ProviderRequestError } from "./http";
import { oneLine, text } from "./event-format";
import type { ConnectorActionStatement } from "./provider";
import { quoteRetrievedText } from "./actions/common";
import { describeGoogleError } from "./google-provider-error";
import { googleHeaders } from "./actions/google-headers";

export const GCP_PROJECT = /^(?:[a-z][a-z0-9-]{4,28}[a-z0-9]|[1-9][0-9]{5,19})$/u;
export const PAGE_SIZE = 30;
export const PAGE_TOKEN = /^[A-Za-z0-9._~+/=-]{1,512}$/u;
export const RFC1035_NAME = /^[a-z](?:[a-z0-9-]{0,61}[a-z0-9])?$/u;
type Credentials = Readonly<Record<string, string>>;

export function hasControlChars(value: string): boolean {
  return [...value].some((char) => char.charCodeAt(0) < 32 || char.charCodeAt(0) === 127);
}

export function validatePageToken(raw: unknown): string | undefined | null {
  if (raw === undefined) return undefined;
  return typeof raw === "string" && PAGE_TOKEN.test(raw) ? raw : null;
}

export function parsePagedProject(statement: ConnectorActionStatement): Record<string, string> | string {
  const target = project(statement);
  if (typeof target === "string") return target;
  const raw = optionsJson(statement, ["pageToken"], true);
  if (typeof raw === "string") return raw;
  const token = validatePageToken(raw.pageToken);
  if (token === null) return "pageToken must be a valid continuation token";
  return { ...target, ...(token ? { pageToken: token } : {}) };
}

export function parseScopedId(
  statement: ConnectorActionStatement,
  pattern: RegExp,
  label: string,
  requireEmpty = false,
): { project: string; id: string } | string {
  if (requireEmpty && statement.text.trim()) return `this action takes only <project>/<${label}>`;
  const parts = statement.target.split("/");
  if (parts.length !== 2 || !GCP_PROJECT.test(parts[0]!) || !pattern.test(parts[1]!)) {
    return `use <project>/<${label}>`;
  }
  return { project: parts[0]!, id: parts[1]! };
}

export function parseDisplayName(raw: unknown, max = 200): string | null {
  if (typeof raw !== "string" || !raw.trim() || raw.length > max || hasControlChars(raw)) return null;
  return raw.trim();
}

export function appendNextPageToken(rows: string[], result: Record<string, unknown>): void {
  if (typeof result.nextPageToken === "string" && result.nextPageToken) {
    rows.push(columns("Next pageToken", result.nextPageToken));
  }
}

export function parseProjectJson(
  statement: ConnectorActionStatement,
  keys: readonly string[],
  emptyAllowed = false,
): { project: string; raw: Record<string, unknown> } | string {
  const target = project(statement);
  if (typeof target === "string") return target;
  const raw = optionsJson(statement, keys, emptyAllowed);
  return typeof raw === "string" ? raw : { project: target.project, raw };
}

export function parseScopedJson(
  statement: ConnectorActionStatement,
  pattern: RegExp,
  label: string,
  keys: readonly string[],
  emptyAllowed = false,
): { project: string; id: string; raw: Record<string, unknown> } | string {
  const target = parseScopedId(statement, pattern, label);
  if (typeof target === "string") return target;
  const raw = optionsJson(statement, keys, emptyAllowed);
  return typeof raw === "string" ? raw : { ...target, raw };
}


export async function request(
  credentials: Credentials,
  url: URL | string,
  json?: unknown,
  quotaProject?: string,
  method?: "GET" | "POST" | "PATCH" | "PUT" | "DELETE",
) {
  if (quotaProject !== undefined && !GCP_PROJECT.test(quotaProject)) throw new ProviderRequestError(400, "Invalid Google Cloud quota project");
  const resolvedMethod = method ?? (json === undefined ? undefined : "POST");
  return providerJson(url, { describeError: describeGoogleError,
    headers: { ...googleHeaders(credentials, "Google Cloud"), ...(quotaProject ? { "x-goog-user-project": quotaProject } : {}) },
    ...(resolvedMethod ? { method: resolvedMethod } : {}),
    ...(json === undefined ? {} : { json }) });
}

export function list(result: Record<string, unknown>, key: string): unknown[] {
  if (result[key] !== undefined && !Array.isArray(result[key])) {
    throw new ProviderRequestError(502, `Google Cloud did not return a ${key} list`);
  }
  return ((result[key] ?? []) as unknown[]).slice(0, PAGE_SIZE);
}

export function report(title: string, rows: string[], result: Record<string, unknown>, url?: string) {
  const content = rows.join("\n");
  const truncated = content.length > 12_000 || Boolean(result.nextPageToken) ||
    Object.values(result).some(value => Array.isArray(value) && value.length > PAGE_SIZE);
  return { summary: `${title}${truncated ? " (truncated; first page only)" : ""}:\n` +
    quoteRetrievedText(content.slice(0, 12_000) || "(no results)"), ...(url ? { url } : {}) };
}

export function columns(...values: unknown[]): string {
  return values.map(value => oneLine(typeof value === "boolean" ? String(value) : text(value), 400)).join("\t");
}

export function project(statement: ConnectorActionStatement) {
  return GCP_PROJECT.test(statement.target) ? { project: statement.target } : "name a Google Cloud project ID or number";
}

export function projectOnly(statement: ConnectorActionStatement) {
  return statement.text.trim() ? "this action takes only a project ID or number" : project(statement);
}

export function optionsJson(statement: ConnectorActionStatement, keys: readonly string[], emptyAllowed = false): Record<string, unknown> | string {
  if (statement.text.length > 3_000) return "options must be at most 3000 characters";
  try {
    const value: unknown = emptyAllowed && !statement.text.trim() ? {} : JSON.parse(statement.text);
    if (!value || typeof value !== "object" || Array.isArray(value)) return "options must be a JSON object";
    return Object.keys(value).some(key => !keys.includes(key)) ? `options are ${keys.join(", ")}` : value as Record<string, unknown>;
  } catch { return "options must be a JSON object"; }
}
