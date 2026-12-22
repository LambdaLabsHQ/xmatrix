import {
  asc_build_jwt_unsigned, asc_decode_cursor, asc_encode_cursor, asc_format_error_message,
  asc_format_problem, asc_freeze_app_input, asc_parse_resource, asc_plan_webhook_sync,
  asc_process_page_response, asc_related_id, asc_related_ids, asc_validate_credentials,
  asc_validate_relationship_snapshot, asc_validate_url_parts,
} from "#mbt/connectors_core";
import { readBoundedStream } from "@xmatrix/protocol";
import { shieldJson, unshieldValue } from "../mbt-json";
import { pemPrivateKeyBytes } from "../push/apns";
import { base64UrlEncodeValue } from "../relay-v2-primitives";
import { requestAppleOperation } from "./app-store-connect-schema";
import { connectorIngressUrl } from "./credentials";
import { record, text } from "./event-format";
import { ConnectorRemedy, providerJson, ProviderRequestError } from "./http";
import type { ConnectorAction, ConnectorSubscriptionSync } from "./provider";

const ORIGIN = "https://api.appstoreconnect.apple.com";
const MAX_PAGES = 5, MAX_COMPLETE_PAGES = 20, MAX_LIST_BYTES = 1024 * 1024, MAX_REPORT_BYTES = 2 * 1024 * 1024, REPORT_TIMEOUT_MS = 30_000;
export const BUNDLE_ID = /^[A-Za-z0-9][A-Za-z0-9.-]{0,154}$/u;

type Credentials = Readonly<Record<string, string>>;
export interface AppleResource { id: string; type: string; attributes: Record<string, unknown>; relationships: Record<string, unknown> }
export interface AppleCollection { rows: AppleResource[]; included: AppleResource[] }
export interface ApplePreviewCollection extends AppleCollection { incomplete: boolean; next?: string; cursor?: string }
export interface ApplePaginationOptions {
  pages?: number; cursor?: string; maxPageSize?: number;
  validateRow?: (raw: unknown, resource: AppleResource | undefined) => void;
  preserveFilters?: boolean; pageLabel?: string; incompleteMessage?: string; incompleteStatus?: number;
}
export interface AppStoreConnectApi {
  request(path: string, init?: { method?: "GET" | "POST" | "PATCH" | "DELETE"; query?: Record<string, string>; data?: unknown; included?: unknown[]; quiet?: boolean; accept?: string; timeoutMs?: number }): Promise<Record<string, unknown>>;
  listComplete(path: string, query?: Record<string, string>, options?: { pages?: number; incompleteMessage?: string }): Promise<AppleCollection>;
  listPreview(path: string, query?: Record<string, string>, pagesOrOptions?: number | { pages?: number; cursor?: string }): Promise<ApplePreviewCollection>;
  report(path: string, query: Record<string, string>, accept?: string): Promise<string | undefined>;
}

export function appleResource(value: unknown): AppleResource | undefined {
  const { json, shielded } = shieldJson(value), res = asc_parse_resource(json);
  return res ? unshieldValue(JSON.parse(res) as AppleResource, shielded) : undefined;
}
export function ascData(response: Record<string, unknown>, missingMessage: string): AppleResource {
  const row = appleResource(response.data);
  if (!row) throw new ProviderRequestError(502, missingMessage);
  return row;
}
export function relatedId(row: AppleResource, name: string): string | undefined { return asc_related_id(shieldJson(row).json, name) || undefined; }
export function relatedIds(row: AppleResource, name: string): string[] { return [...asc_related_ids(shieldJson(row).json, name)]; }
export const relation = (type: string, id: string) => ({ data: { type, id } });

/** Swallow only 404 responses for optional App Store Connect resources. */
export async function optional404<T>(read: Promise<T>): Promise<T | undefined> {
  try { return await read; } catch (error) {
    if (error instanceof ProviderRequestError && error.status === 404) return undefined;
    throw error;
  }
}

/** Inflate gzipped report/segment bytes within a strict byte cap, or decode plain UTF-8 text. */
export async function inflateIfGzip(bytes: Uint8Array, maxBytes: number, errorMessage: string, signal: AbortSignal): Promise<string> {
  if (bytes.length < 2 || bytes[0] !== 0x1f || bytes[1] !== 0x8b) return new TextDecoder().decode(bytes);
  const inflated = new Response(new Blob([new Uint8Array(bytes)]).stream().pipeThrough(new DecompressionStream("gzip")));
  return new TextDecoder().decode(await readBoundedStream(inflated.body, maxBytes, () => new ProviderRequestError(502, errorMessage), signal));
}

/** Shared JSON:API PATCH helper for App Store Connect resources. */
export const ascPatch = (
  api: AppStoreConnectApi,
  type: string,
  id: string,
  body: { attributes?: Record<string, unknown>; relationships?: Record<string, unknown> },
  opts?: { path?: string; quiet?: boolean },
) => api.request(opts?.path ?? `/v1/${type}/${encodeURIComponent(id)}`, {
  method: "PATCH", quiet: opts?.quiet, data: { type, id, ...body },
});

/** Shared JSON:API POST helper for App Store Connect resources. */
export const ascCreate = (
  api: AppStoreConnectApi,
  type: string,
  body: { attributes?: Record<string, unknown>; relationships?: Record<string, unknown>; included?: unknown[] },
  opts?: { path?: string; quiet?: boolean },
) => api.request(opts?.path ?? `/v1/${type}`, {
  method: "POST", quiet: opts?.quiet,
  data: { type, ...(body.attributes ? { attributes: body.attributes } : {}), ...(body.relationships ? { relationships: body.relationships } : {}) },
  ...(body.included ? { included: body.included } : {}),
});

/** Shared JSON:API upsert: PATCH when `existing` is present, otherwise POST with `createAttributes`/`relationships`. */
export const ascUpsert = (
  api: AppStoreConnectApi,
  existing: AppleResource | undefined,
  type: string,
  attributes: Record<string, unknown>,
  create: { attributes?: Record<string, unknown>; relationships: Record<string, unknown> },
  opts?: { quiet?: boolean },
) => existing
  ? ascPatch(api, type, existing.id, { attributes }, opts)
  : ascCreate(api, type, { attributes: create.attributes ?? attributes, relationships: create.relationships }, opts);

/** Construct a key-authenticated App Store Connect action. */
export const ascAction = (
  effect: ConnectorAction["effect"],
  parse: ConnectorAction["parse"],
  execute: ConnectorAction["execute"],
): ConnectorAction => ({ effect, requires: ["keyId", "privateKey"], parse, execute });

export function appleRelationshipSnapshot(value: unknown): unknown {
  const { json, shielded } = shieldJson(value), res = asc_validate_relationship_snapshot(json);
  if (!res.ok) throw new ProviderRequestError(res.status, res.error);
  return unshieldValue(JSON.parse(res.payload_json), shielded);
}

function privateKeyBytes(value: string): ArrayBuffer {
  let bytes = pemPrivateKeyBytes(value);
  if (new TextDecoder().decode(bytes.slice(0, 10)) === "-----BEGIN") bytes = pemPrivateKeyBytes(new TextDecoder().decode(bytes));
  return bytes;
}

async function bearer(credentials: Credentials, nowSeconds: number): Promise<string> {
  const valid = asc_validate_credentials(credentials.keyId ?? "", credentials.issuerId ?? "", Boolean(credentials.privateKey));
  if (!valid.ok) throw new ConnectorRemedy(valid.status, valid.error);
  const { keyId, issuerId } = JSON.parse(valid.payload_json) as { keyId: string; issuerId: string };
  let key: CryptoKey;
  try {
    key = await crypto.subtle.importKey("pkcs8", privateKeyBytes(credentials.privateKey!), { name: "ECDSA", namedCurve: "P-256" }, false, ["sign"]);
  } catch {
    throw new ConnectorRemedy(401, "The private key is not a .p8 file from App Store Connect; paste the whole AuthKey file", { kind: "credential", field: "privateKey" });
  }
  const unsigned = asc_build_jwt_unsigned(keyId, issuerId, nowSeconds), signed = new TextEncoder().encode(unsigned);
  const sig = await crypto.subtle.sign({ name: "ECDSA", hash: "SHA-256" }, key, signed.buffer.slice(signed.byteOffset, signed.byteOffset + signed.byteLength) as ArrayBuffer);
  return `Bearer ${unsigned}.${base64UrlEncodeValue(sig)}`;
}

function appleProblem(payload: Record<string, unknown>, quiet: boolean): string | undefined {
  const { json, shielded } = shieldJson(payload);
  return unshieldValue(asc_format_problem(json, quiet), shielded) || undefined;
}

function validatedUrl(origin: string, raw: string, requireVersion: boolean, pageLabel: string, invalidMsg: string): URL {
  let parsed: URL;
  try { parsed = new URL(raw, origin); } catch { throw new ProviderRequestError(502, invalidMsg); }
  const check = asc_validate_url_parts(origin, parsed.origin, parsed.pathname, Boolean(parsed.username || parsed.password || parsed.hash), requireVersion, pageLabel);
  if (!check.ok) throw new ProviderRequestError(check.status, check.error);
  return parsed;
}

function apiUrl(path: string, query: Record<string, string> = {}): URL {
  const url = validatedUrl(ORIGIN, path, true, "link", "App Store Connect returned an invalid link");
  for (const [k, v] of Object.entries(query)) url.searchParams.set(k, v);
  return url;
}

export async function paginateAppleCollection(input: {
  origin: string; readPage: (url: URL, pageIndex: number) => Promise<Record<string, unknown>>;
  path: string; query?: Record<string, string>; options?: ApplePaginationOptions;
}): Promise<ApplePreviewCollection> {
  const { origin, readPage, path, query = {}, options = {} } = input, pageLabel = options.pageLabel ?? "page";
  const validateUrl = (raw: string) => validatedUrl(origin, raw, false, pageLabel, `App Store Connect returned an invalid ${pageLabel} link`);
  const initial = validateUrl(path);
  for (const [k, v] of Object.entries(query)) initial.searchParams.set(k, v);
  const checkScope = (target: URL) => {
    if (target.pathname !== initial.pathname) throw new ProviderRequestError(502, `App Store Connect returned a ${pageLabel} outside this collection`);
    if (options.preserveFilters && Object.entries(query).some(([k, v]) => k.startsWith("filter[") && target.searchParams.get(k) !== v)) {
      throw new ProviderRequestError(502, `App Store Connect returned a ${pageLabel} outside this relationship`);
    }
  };
  let nextUrl: URL | undefined = initial;
  if (options.cursor) {
    const decoded = asc_decode_cursor(options.cursor);
    if (!decoded.ok) throw new ProviderRequestError(decoded.status, decoded.error);
    nextUrl = validateUrl(`${initial.pathname}${decoded.payload_json}`);
    checkScope(nextUrl);
  }
  const rows: AppleResource[] = [], included: AppleResource[] = [], visited = new Set<string>();
  const limit = Math.max(1, Math.min(options.pages ?? MAX_PAGES, MAX_COMPLETE_PAGES));
  for (let page = 0; nextUrl && page < limit; page += 1) {
    const href = nextUrl.toString();
    if (visited.has(href)) throw new ProviderRequestError(502, `App Store Connect repeated a ${pageLabel}`);
    visited.add(href);
    const response = await readPage(nextUrl, page);
    const { json, shielded } = shieldJson(response);
    const proc = asc_process_page_response(json, options.maxPageSize ?? 0, pageLabel);
    if (!proc.ok) throw new ProviderRequestError(proc.status, proc.error);
    const pageData = unshieldValue(JSON.parse(proc.payload_json) as { rows: AppleResource[]; included: AppleResource[]; nextLink: string }, shielded);
    if (options.validateRow && Array.isArray(response.data)) {
      for (const raw of response.data) options.validateRow(raw, appleResource(raw));
    }
    rows.push(...pageData.rows);
    included.push(...pageData.included);
    if (!pageData.nextLink) { nextUrl = undefined; break; }
    const target = validateUrl(pageData.nextLink);
    checkScope(target);
    if (visited.has(target.toString())) throw new ProviderRequestError(502, `App Store Connect repeated a ${pageLabel}`);
    nextUrl = target;
  }
  const next = nextUrl?.toString(), cursor = nextUrl ? (asc_encode_cursor(nextUrl.search) || undefined) : undefined;
  return { rows, included, incomplete: Boolean(next), ...(next ? { next } : {}), ...(cursor ? { cursor } : {}) };
}

export function appStoreConnect(credentials: Credentials, now: () => number = Date.now): AppStoreConnectApi {
  let authorization: Promise<string> | undefined, authenticated = false;
  const request: AppStoreConnectApi["request"] = async (path, init = {}) => {
    const method = init.method ?? "GET";
    for (let attempt = 0; ; attempt += 1) {
      authorization ??= bearer(credentials, Math.floor(now() / 1_000));
      let problem: string | undefined;
      try {
        const response = await providerJson(apiUrl(path, init.query), {
          method, maxBytes: MAX_LIST_BYTES, ...(init.timeoutMs !== undefined ? { timeoutMs: init.timeoutMs } : {}),
          headers: { authorization: await authorization, ...(init.accept ? { accept: init.accept } : {}) },
          ...(init.data === undefined ? {} : { json: { data: init.data, ...(init.included ? { included: init.included } : {}) } }),
          describeError: (payload) => problem = appleProblem(payload, init.quiet === true),
        });
        authenticated = true;
        return response;
      } catch (error) {
        if (!(error instanceof ProviderRequestError)) throw error;
        if (method === "GET" && error.status === 401 && authenticated && attempt === 0) { authorization = undefined; continue; }
        throw new ProviderRequestError(error.status, asc_format_error_message(error.status, problem ?? "", error.message, false), error.failureKind, error.retryAfterMs);
      }
    }
  };
  const paginate = (path: string, query: Record<string, string> = {}, options: ApplePaginationOptions = {}) =>
    paginateAppleCollection({ origin: ORIGIN, path, query, options, readPage: (url) => request(url.toString()) });
  return {
    request,
    async report(path, query, accept = "application/a-gzip") {
      authorization ??= bearer(credentials, Math.floor(now() / 1_000));
      const signal = AbortSignal.timeout(REPORT_TIMEOUT_MS);
      const response = await fetch(apiUrl(path, query), { redirect: "manual", signal, headers: { authorization: await authorization, accept, "user-agent": "xMatrix-Connectors" } });
      const bytes = await readBoundedStream(response.body, MAX_REPORT_BYTES, () => new ProviderRequestError(502, "App Store Connect report is too large"), signal);
      if (response.status === 404) return undefined;
      if (!response.ok) {
        let payload: Record<string, unknown> = {};
        try { payload = record(JSON.parse(new TextDecoder().decode(bytes))); } catch { /* not JSON */ }
        throw new ProviderRequestError(response.status, asc_format_error_message(response.status, appleProblem(payload, false) ?? "", "", true), "http_status");
      }
      return inflateIfGzip(bytes, MAX_REPORT_BYTES * 8, "App Store Connect report is too large", signal);
    },
    async listComplete(path, query = {}, options = {}) {
      const result = await paginate(path, query, { pages: options.pages ?? MAX_PAGES });
      if (result.incomplete) throw new ProviderRequestError(409, options.incompleteMessage ?? "Apple returned more items than this action can inspect; nothing was changed");
      return { rows: result.rows, included: result.included };
    },
    listPreview(path, query = {}, pagesOrOptions) {
      return paginate(path, query, typeof pagesOrOptions === "number" ? { pages: pagesOrOptions } : (pagesOrOptions ?? {}));
    },
  };
}

export async function appleApp(api: AppStoreConnectApi, bundleId: string): Promise<AppleResource> {
  const query = { "fields[apps]": "name,bundleId,sku,primaryLocale,contentRightsDeclaration", limit: "200" };
  const named = (rows: AppleResource[]) => rows.filter((a) => text(a.attributes.bundleId).toLowerCase() === bundleId.toLowerCase());
  let apps = named((await api.listComplete("/v1/apps", { ...query, "filter[bundleId]": bundleId })).rows);
  if (!apps.length) apps = named((await api.listComplete("/v1/apps", query)).rows);
  if (apps.length !== 1) throw new ProviderRequestError(404, `${bundleId} is not an app this API key can see; create the app record in App Store Connect first`);
  return apps[0]!;
}

export function freezeAppleAppInput(app: AppleResource, input: Record<string, string>, extraPreview: Record<string, string> = {}): Record<string, string> {
  const a = shieldJson(app), i = shieldJson(input), e = shieldJson(extraPreview);
  return unshieldValue(JSON.parse(asc_freeze_app_input(a.json, i.json, e.json)) as Record<string, string>, a.shielded || i.shielded || e.shielded);
}

export async function verifyAppStoreConnect(credentials: Credentials): Promise<void> {
  const response = await requestAppleOperation(appStoreConnect(credentials), "apps_getCollection", { query: { "fields[apps]": ["bundleId"], limit: 1 } });
  if (!Array.isArray(response.data)) throw new ProviderRequestError(502, "App Store Connect did not return an app list");
}

export const APP_STORE_CONNECT_SUBSCRIPTIONS: ConnectorSubscriptionSync = {
  async sync({ env, spaceId, credentials, source, subscribed }) {
    if (source === "*") return undefined;
    const origin = env.HUB_URL?.trim();
    if (!origin || !credentials.ingressKey) throw new ProviderRequestError(503, "App Store Connect ingress is not configured");
    const api = appStoreConnect(credentials), app = await appleApp(api, source);
    const hooks = (await api.listComplete(`/v1/apps/${encodeURIComponent(app.id)}/webhooks`, { "fields[webhooks]": "enabled,eventTypes,name,url", limit: "50" })).rows;
    const planned = asc_plan_webhook_sync(shieldJson({
      spaceId, subscribed, appId: app.id, bundleId: text(app.attributes.bundleId),
      ingressUrl: connectorIngressUrl(origin, "appstoreconnect", spaceId, credentials.ingressKey),
      webhookSecret: credentials.webhookSecret ?? "", hooks,
    }).json);
    if (!planned.ok) throw new ProviderRequestError(planned.status, planned.error);
    const plan = JSON.parse(planned.payload_json) as { deleteIds: string[]; action: "none" | "patch" | "post"; currentId?: string; attributes?: Record<string, unknown> };
    for (const id of plan.deleteIds) await api.request(`/v1/webhooks/${encodeURIComponent(id)}`, { method: "DELETE" });
    if (plan.action === "patch" && plan.currentId) await api.request(`/v1/webhooks/${encodeURIComponent(plan.currentId)}`, { method: "PATCH", data: { type: "webhooks", id: plan.currentId, attributes: plan.attributes } });
    else if (plan.action === "post") await api.request("/v1/webhooks", { method: "POST", data: { type: "webhooks", attributes: plan.attributes, relationships: { app: relation("apps", app.id) } } });
    return undefined;
  },
};
