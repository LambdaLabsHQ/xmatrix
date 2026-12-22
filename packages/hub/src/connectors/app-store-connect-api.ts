import { readBoundedStream } from "@xmatrix/protocol";
import { base64UrlDecode, base64UrlEncodeValue } from "../relay-v2-primitives";
import { pemPrivateKeyBytes } from "../push/apns";
import { requestAppleOperation } from "./app-store-connect-schema";
import { connectorIngressUrl } from "./credentials";
import { oneLine, record, text } from "./event-format";
import { ConnectorRemedy, providerJson, ProviderRequestError } from "./http";
import type { ConnectorAction, ConnectorSubscriptionSync } from "./provider";

const ORIGIN = "https://api.appstoreconnect.apple.com";
const TOKEN_SECONDS = 600;
const MAX_PAGES = 5;
const MAX_COMPLETE_PAGES = 20;
const MAX_CURSOR_BYTES = 1_024;
const CURSOR_TOKEN = /^[A-Za-z0-9_-]{1,1400}$/u;
const MAX_LIST_BYTES = 1024 * 1024;
const MAX_PROBLEM = 900;
const MAX_REPORT_BYTES = 2 * 1024 * 1024;
const REPORT_TIMEOUT_MS = 30_000;

export const BUNDLE_ID = /^[A-Za-z0-9][A-Za-z0-9.-]{0,154}$/u;
const WEBHOOK_EVENTS = [
  "APP_STORE_VERSION_APP_VERSION_STATE_UPDATED",
  "BUILD_UPLOAD_STATE_UPDATED",
  "BUILD_BETA_DETAIL_EXTERNAL_BUILD_STATE_UPDATED",
  "BETA_FEEDBACK_SCREENSHOT_SUBMISSION_CREATED",
  "BETA_FEEDBACK_CRASH_SUBMISSION_CREATED",
];
const webhookName = (spaceId: string) => `xMatrix · ${spaceId}`;

type Credentials = Readonly<Record<string, string>>;

export interface AppleResource {
  id: string;
  type: string;
  attributes: Record<string, unknown>;
  relationships: Record<string, unknown>;
}

export interface AppleCollection { rows: AppleResource[]; included: AppleResource[] }
export interface ApplePreviewCollection extends AppleCollection { incomplete: boolean; next?: string; cursor?: string }

export interface ApplePaginationOptions {
  pages?: number;
  cursor?: string;
  maxPageSize?: number;
  validateRow?: (raw: unknown, resource: AppleResource | undefined) => void;
  preserveFilters?: boolean;
  pageLabel?: string;
  incompleteMessage?: string;
  incompleteStatus?: number;
}

export interface AppStoreConnectApi {
  request(path: string, init?: {
    method?: "GET" | "POST" | "PATCH" | "DELETE"; query?: Record<string, string>;
    data?: unknown; included?: unknown[]; quiet?: boolean; accept?: string; timeoutMs?: number;
  }): Promise<Record<string, unknown>>;
  listComplete(path: string, query?: Record<string, string>, options?: { pages?: number; incompleteMessage?: string }): Promise<AppleCollection>;
  listPreview(path: string, query?: Record<string, string>, pagesOrOptions?: number | { pages?: number; cursor?: string }): Promise<ApplePreviewCollection>;
  report(path: string, query: Record<string, string>, accept?: string): Promise<string | undefined>;
}

export function appleResource(value: unknown): AppleResource | undefined {
  const row = record(value);
  return typeof row.id === "string" && row.id && typeof row.type === "string"
    ? { id: row.id, type: row.type, attributes: record(row.attributes), relationships: record(row.relationships) } : undefined;
}

export function ascData(response: Record<string, unknown>, missingMessage: string): AppleResource {
  const row = appleResource(response.data);
  if (!row) throw new ProviderRequestError(502, missingMessage);
  return row;
}

export const relatedId = (row: AppleResource, name: string): string | undefined =>
  text(record(record(row.relationships[name]).data).id) || undefined;

export const relatedIds = (row: AppleResource, name: string): string[] => {
  const data = record(row.relationships[name]).data;
  return (Array.isArray(data) ? data : []).flatMap(item => text(record(item).id) || []);
};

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

/** A digest may authorize a write only from complete, unambiguous JSON:API linkage. */
export function appleRelationshipSnapshot(value: unknown): unknown {
  const relationship = record(value), data = relationship.data;
  const incomplete = () => new ProviderRequestError(502,
    "Apple did not return a complete, unambiguous relationship snapshot; inspect the full relationship before planning a write");
  const isObj = (v: unknown) => v !== null && typeof v === "object" && !Array.isArray(v);
  if ([relationship.links, relationship.meta, record(relationship.meta).paging].some(v => v !== undefined && !isObj(v))) throw incomplete();
  if (!Object.hasOwn(relationship, "data") || record(relationship.links).next != null) throw incomplete();
  const rows = data === null ? [] : Array.isArray(data) ? data : [data];
  const total = record(record(relationship.meta).paging).total;
  if (total !== undefined && (typeof total !== "number" || !Number.isSafeInteger(total) || total !== rows.length)) throw incomplete();
  const seen = new Set<string>();
  for (const item of rows) {
    const row = record(item);
    if (typeof row.type !== "string" || !/^[A-Za-z][A-Za-z0-9]{0,99}$/u.test(row.type)
      || typeof row.id !== "string" || !/^[A-Za-z0-9][A-Za-z0-9._~-]{0,199}$/u.test(row.id)) throw incomplete();
    const key = `${row.type}:${row.id}`;
    if (seen.has(key)) throw incomplete();
    seen.add(key);
  }
  return data;
}

function privateKeyBytes(value: string): ArrayBuffer {
  let bytes = pemPrivateKeyBytes(value);
  if (new TextDecoder().decode(bytes.slice(0, 10)) === "-----BEGIN") bytes = pemPrivateKeyBytes(new TextDecoder().decode(bytes));
  return bytes;
}

async function bearer(credentials: Credentials, nowSeconds: number): Promise<string> {
  const keyId = credentials.keyId?.trim() ?? "", issuerId = credentials.issuerId?.trim() ?? "";
  if (!/^[A-Z0-9]{8,20}$/u.test(keyId) || !credentials.privateKey || (issuerId && !/^[0-9a-f-]{36}$/iu.test(issuerId))) {
    throw new ConnectorRemedy(401, "Save the App Store Connect API key first: Key ID, the .p8 private key, and the Issuer ID for a team key");
  }
  let key: CryptoKey;
  try {
    key = await crypto.subtle.importKey("pkcs8", privateKeyBytes(credentials.privateKey), { name: "ECDSA", namedCurve: "P-256" }, false, ["sign"]);
  } catch {
    throw new ConnectorRemedy(401, "The private key is not a .p8 file from App Store Connect; paste the whole AuthKey file",
      { kind: "credential", field: "privateKey" });
  }
  const claims = { iat: nowSeconds - 30, exp: nowSeconds + TOKEN_SECONDS, aud: "appstoreconnect-v1" };
  const unsigned = `${base64UrlEncodeValue(JSON.stringify({ alg: "ES256", kid: keyId, typ: "JWT" }))}.${
    base64UrlEncodeValue(JSON.stringify(issuerId ? { iss: issuerId, ...claims } : { sub: "user", ...claims }))}`;
  const signed = new TextEncoder().encode(unsigned);
  const signature = await crypto.subtle.sign({ name: "ECDSA", hash: "SHA-256" }, key,
    signed.buffer.slice(signed.byteOffset, signed.byteOffset + signed.byteLength) as ArrayBuffer);
  return `Bearer ${unsigned}.${base64UrlEncodeValue(signature)}`;
}

function appleProblem(payload: Record<string, unknown>, quiet: boolean): string | undefined {
  const errors = (Array.isArray(payload.errors) ? payload.errors : []).map(record);
  if (quiet) return errors.map(e => text(e.code)).filter(Boolean).slice(0, 3).join("; ") || undefined;
  const lines = errors.flatMap(e => [
    text(e.detail) || text(e.title) || text(e.code),
    ...Object.values(record(record(e.meta).associatedErrors)).flatMap(l => Array.isArray(l) ? l : [])
      .map(r => text(record(r).detail) || text(record(r).title)),
  ]).filter(Boolean);
  return lines.length ? oneLine([...new Set(lines)].join("; "), MAX_PROBLEM) : undefined;
}

function originUrl(raw: string, origin: string, label: string, requireVersioned = false): URL {
  let parsed: URL;
  try { parsed = new URL(raw, origin); } catch { throw new ProviderRequestError(502, `App Store Connect returned an invalid ${label} link`); }
  if (parsed.origin !== origin || (requireVersioned && !/^\/v[1-9]\//u.test(parsed.pathname))
    || parsed.username || parsed.password || parsed.hash) {
    throw new ProviderRequestError(502, `App Store Connect returned a ${label} outside its API`);
  }
  return parsed;
}

function apiUrl(path: string, query: Record<string, string> = {}): URL {
  const url = originUrl(path, ORIGIN, "link", true);
  for (const [name, value] of Object.entries(query)) url.searchParams.set(name, value);
  return url;
}

const encodeApplePageCursor = (target: URL): string | undefined =>
  target.search && target.search.length <= MAX_CURSOR_BYTES ? base64UrlEncodeValue(target.search) : undefined;

function decodeApplePageCursor(cursor: string): string {
  if (!CURSOR_TOKEN.test(cursor)) throw new ProviderRequestError(400, "Invalid App Store Connect pagination cursor");
  let decoded: string;
  try { decoded = base64UrlDecode(cursor); } catch { throw new ProviderRequestError(400, "Invalid App Store Connect pagination cursor"); }
  if (!decoded.startsWith("?") || decoded.length > MAX_CURSOR_BYTES || /[\r\n#]/u.test(decoded)) {
    throw new ProviderRequestError(400, "Invalid App Store Connect pagination cursor");
  }
  return decoded;
}

/** Shared bounded JSON:API collection paginator for both public API and website `iris` endpoints. */
export async function paginateAppleCollection(input: {
  origin: string;
  readPage: (url: URL, pageIndex: number) => Promise<Record<string, unknown>>;
  path: string;
  query?: Record<string, string>;
  options?: ApplePaginationOptions;
}): Promise<ApplePreviewCollection> {
  const { origin, readPage, path, query = {}, options = {} } = input, pageLabel = options.pageLabel ?? "page";
  const validateUrl = (raw: string) => originUrl(raw, origin, pageLabel);
  const initial = validateUrl(path);
  for (const [name, value] of Object.entries(query)) initial.searchParams.set(name, value);
  const checkScope = (target: URL) => {
    if (target.pathname !== initial.pathname) throw new ProviderRequestError(502, `App Store Connect returned a ${pageLabel} outside this collection`);
    if (options.preserveFilters && Object.entries(query).some(([k, v]) => k.startsWith("filter[") && target.searchParams.get(k) !== v)) {
      throw new ProviderRequestError(502, `App Store Connect returned a ${pageLabel} outside this relationship`);
    }
  };
  let nextUrl: URL | undefined = initial;
  if (options.cursor) {
    nextUrl = validateUrl(`${initial.pathname}${decodeApplePageCursor(options.cursor)}`);
    checkScope(nextUrl);
  }
  const rows: AppleResource[] = [], included: AppleResource[] = [], visited = new Set<string>();
  const limit = Math.max(1, Math.min(options.pages ?? MAX_PAGES, MAX_COMPLETE_PAGES));
  for (let page = 0; nextUrl && page < limit; page += 1) {
    const href = nextUrl.toString();
    if (visited.has(href)) throw new ProviderRequestError(502, `App Store Connect repeated a ${pageLabel}`);
    visited.add(href);
    const response = await readPage(nextUrl, page);
    if (!Array.isArray(response.data) || (options.maxPageSize !== undefined && response.data.length > options.maxPageSize)) {
      throw new ProviderRequestError(502, "App Store Connect did not return a list");
    }
    for (const raw of response.data) {
      const resource = appleResource(raw);
      options.validateRow?.(raw, resource);
      if (resource) rows.push(resource);
    }
    included.push(...(Array.isArray(response.included) ? response.included : []).flatMap(row => appleResource(row) ?? []));
    const rawLink = record(response.links).next;
    if (rawLink !== undefined && rawLink !== null && typeof rawLink !== "string") {
      throw new ProviderRequestError(502, `App Store Connect returned an invalid ${pageLabel} link`);
    }
    const link = text(rawLink);
    if (!link) {
      nextUrl = undefined;
      break;
    }
    const target = validateUrl(link);
    checkScope(target);
    if (visited.has(target.toString())) throw new ProviderRequestError(502, `App Store Connect repeated a ${pageLabel}`);
    nextUrl = target;
  }
  const next = nextUrl?.toString(), cursor = nextUrl ? encodeApplePageCursor(nextUrl) : undefined;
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
          describeError: payload => (problem = appleProblem(payload, init.quiet === true)),
        });
        authenticated = true;
        return response;
      } catch (error) {
        if (!(error instanceof ProviderRequestError)) throw error;
        if (method === "GET" && error.status === 401 && authenticated && attempt === 0) {
          authorization = undefined;
          continue;
        }
        const hint = error.status === 401 ? " (check the Issuer ID, Key ID and private key, and that the key is still active)"
          : error.status === 403 ? " (the API key's role does not allow this)" : "";
        throw new ProviderRequestError(error.status, problem
          ? `App Store Connect returned ${error.status}: ${problem}${hint}` : `${error.message}${hint}`,
          error.failureKind, error.retryAfterMs);
      }
    }
  };
  const paginate = (path: string, query: Record<string, string> = {}, options: ApplePaginationOptions = {}) =>
    paginateAppleCollection({ origin: ORIGIN, path, query, options, readPage: url => request(url.toString()) });
  return {
    request,
    async report(path, query, accept = "application/a-gzip") {
      authorization ??= bearer(credentials, Math.floor(now() / 1_000));
      const signal = AbortSignal.timeout(REPORT_TIMEOUT_MS);
      const response = await fetch(apiUrl(path, query), {
        redirect: "manual", signal, headers: { authorization: await authorization, accept, "user-agent": "xMatrix-Connectors" },
      });
      const bytes = await readBoundedStream(response.body, MAX_REPORT_BYTES,
        () => new ProviderRequestError(502, "App Store Connect report is too large"), signal);
      if (response.status === 404) return undefined;
      if (!response.ok) {
        let payload: Record<string, unknown> = {};
        try { payload = record(JSON.parse(new TextDecoder().decode(bytes))); } catch { /* not JSON */ }
        const problem = appleProblem(payload, false);
        const hint = response.status === 403 ? " (reports need an API key with the Sales, Finance or Admin role)" : "";
        throw new ProviderRequestError(response.status, `App Store Connect returned ${response.status}${problem ? `: ${problem}` : ""}${hint}`, "http_status");
      }
      return inflateIfGzip(bytes, MAX_REPORT_BYTES * 8, "App Store Connect report is too large", signal);
    },
    async listComplete(path, query = {}, options = {}) {
      const result = await paginate(path, query, { pages: options.pages ?? MAX_PAGES });
      if (result.incomplete) {
        throw new ProviderRequestError(409, options.incompleteMessage ?? "Apple returned more items than this action can inspect; nothing was changed");
      }
      return { rows: result.rows, included: result.included };
    },
    listPreview(path, query = {}, pagesOrOptions) {
      return paginate(path, query, typeof pagesOrOptions === "number" ? { pages: pagesOrOptions } : (pagesOrOptions ?? {}));
    },
  };
}

export async function appleApp(api: AppStoreConnectApi, bundleId: string): Promise<AppleResource> {
  const query = { "fields[apps]": "name,bundleId,sku,primaryLocale,contentRightsDeclaration", limit: "200" };
  const named = (rows: AppleResource[]) => rows.filter(a => text(a.attributes.bundleId).toLowerCase() === bundleId.toLowerCase());
  let apps = named((await api.listComplete("/v1/apps", { ...query, "filter[bundleId]": bundleId })).rows);
  if (!apps.length) apps = named((await api.listComplete("/v1/apps", query)).rows);
  if (apps.length !== 1) {
    throw new ProviderRequestError(404, `${bundleId} is not an app this API key can see; create the app record in App Store Connect first`);
  }
  return apps[0]!;
}

export function freezeAppleAppInput(
  app: AppleResource,
  input: Record<string, string>,
  extraPreview: Record<string, string> = {},
): Record<string, string> {
  const bundleId = text(app.attributes.bundleId) || input.app!;
  const appName = oneLine(text(app.attributes.name), 120) || input.app!;
  return { ...input, frozenAppId: app.id, frozenBundleId: bundleId, preview: JSON.stringify({ app: `${appName} (${bundleId})`,
    appleAppId: app.id, ...extraPreview }) };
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
    const hooks = (await api.listComplete(`/v1/apps/${encodeURIComponent(app.id)}/webhooks`,
      { "fields[webhooks]": "enabled,eventTypes,name,url", limit: "50" })).rows.filter(h => text(h.attributes.name) === webhookName(spaceId));
    const remove = (hook: AppleResource) => api.request(`/v1/webhooks/${encodeURIComponent(hook.id)}`, { method: "DELETE" });
    if (!subscribed) {
      for (const hook of hooks) await remove(hook);
      return undefined;
    }
    if (!credentials.webhookSecret) throw new ProviderRequestError(409, "The connection has no webhook secret; save its credentials again");
    const url = new URL(connectorIngressUrl(origin, "appstoreconnect", spaceId, credentials.ingressKey));
    url.searchParams.set("app", text(app.attributes.bundleId).toLowerCase());
    if (/^\d{1,20}$/u.test(app.id)) url.searchParams.set("id", app.id);
    const attributes = { enabled: true, eventTypes: WEBHOOK_EVENTS, name: webhookName(spaceId), secret: credentials.webhookSecret, url: url.toString() };
    const [current, ...duplicates] = hooks;
    for (const hook of duplicates) await remove(hook);
    await ascUpsert(api, current, "webhooks", attributes, { relationships: { app: relation("apps", app.id) } });
    return undefined;
  },
};
