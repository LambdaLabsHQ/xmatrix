import { readBoundedStream } from "@xmatrix/protocol";
import { base64UrlDecode } from "../relay-v2-primitives";
import { pemPrivateKeyBytes } from "../push/apns";
import { requestAppleOperation } from "./app-store-connect-schema";
import { base64UrlEncodeValue } from "../relay-v2-primitives";
import { connectorIngressUrl } from "./credentials";
import { oneLine, record, text } from "./event-format";
import { ConnectorRemedy, providerJson, ProviderRequestError } from "./http";
import type { ConnectorSubscriptionSync } from "./provider";

/*
 * App Store Connect API for the connector (docs/operations/app-connectors.md).
 * The credential is an API key from Users and Access → Integrations: its Key
 * ID, the team's Issuer ID (none for an individual key) and the `.p8` private
 * key. Every call carries a ten-minute ES256 token signed here; the key never
 * leaves the credential store. Requests go only to Apple's API origin, and a
 * pagination link that points anywhere else is refused.
 *
 * Subscribing a Channel to an app makes that app have one webhook, named for
 * the Space, that posts to this connection's ingress with the connection's
 * secret; the Space's last unsubscribe removes it.
 */

const ORIGIN = "https://api.appstoreconnect.apple.com";
const TOKEN_SECONDS = 600;
const MAX_PAGES = 5;
const MAX_COMPLETE_PAGES = 20;
const MAX_CURSOR_BYTES = 1_024;
const CURSOR_TOKEN = /^[A-Za-z0-9_-]{1,1400}$/u;
const MAX_LIST_BYTES = 1024 * 1024;
const MAX_PROBLEM = 900;
/* A sales report is a gzipped tab-separated file; a summary for one month of a small team is kilobytes. */
const MAX_REPORT_BYTES = 2 * 1024 * 1024;
const REPORT_TIMEOUT_MS = 30_000;

export const BUNDLE_ID = /^[A-Za-z0-9][A-Za-z0-9.-]{0,154}$/u;
const WEBHOOK_EVENTS = ["APP_STORE_VERSION_APP_VERSION_STATE_UPDATED", "BUILD_UPLOAD_STATE_UPDATED",
  "BUILD_BETA_DETAIL_EXTERNAL_BUILD_STATE_UPDATED", "BETA_FEEDBACK_SCREENSHOT_SUBMISSION_CREATED",
  "BETA_FEEDBACK_CRASH_SUBMISSION_CREATED"];
const webhookName = (spaceId: string) => `xMatrix · ${spaceId}`;

type Credentials = Readonly<Record<string, string>>;

export interface AppleResource {
  id: string;
  type: string;
  attributes: Record<string, unknown>;
  relationships: Record<string, unknown>;
}

export interface AppleCollection {
  rows: AppleResource[];
  included: AppleResource[];
}

export interface ApplePreviewCollection extends AppleCollection {
  incomplete: boolean;
  next?: string;
  /** Opaque query-only continuation cursor returned when `incomplete` is true. */
  cursor?: string;
}

export interface ApplePaginationOptions {
  pages?: number;
  /** Opaque query-only cursor returned by an earlier `listPreview` call. */
  cursor?: string;
  /** Maximum rows accepted per provider page. */
  maxPageSize?: number;
  /** Optional per-row contract validation for stricter endpoints (review, sandbox). */
  validateRow?: (raw: unknown, resource: AppleResource | undefined) => void;
  /** Require every initial `filter[...]` parameter to remain unchanged across next links. */
  preserveFilters?: boolean;
  /** Label used in malformed/out-of-scope pagination errors (default `"page"`). */
  pageLabel?: string;
  /** Custom error message when `listComplete` exceeds the page bound. */
  incompleteMessage?: string;
  /** HTTP status thrown when `listComplete` exceeds the page bound (default 409). */
  incompleteStatus?: number;
}

export interface AppStoreConnectApi {
  /** One JSON:API call; `data` and `included` (resources created inline) become the request's members. A 204 answers `{}`. */
  request(path: string, init?: { method?: "GET" | "POST" | "PATCH" | "DELETE"; query?: Record<string, string>; data?: unknown; included?: unknown[];
    /** Keep Apple's error text out of the receipt: the call carries review contact or sign-in details. */
    quiet?: boolean; accept?: string; timeoutMs?: number }): Promise<Record<string, unknown>>;
  /** Every page of a scoped collection up to `options.pages` (default 5); fails closed if truncated, repeated, or out of scope. */
  listComplete(path: string, query?: Record<string, string>, options?: { pages?: number; incompleteMessage?: string }): Promise<AppleCollection>;
  /** A bounded preview of a collection up to `pages` pages (default 5), reporting whether more pages remain and a resumable cursor. */
  listPreview(path: string, query?: Record<string, string>, pagesOrOptions?: number | { pages?: number; cursor?: string }): Promise<ApplePreviewCollection>;
  /** A gzipped report (sales, finance) as text; undefined when Apple has no report for that period (404). */
  report(path: string, query: Record<string, string>, accept?: string): Promise<string | undefined>;
}

export function appleResource(value: unknown): AppleResource | undefined {
  const row = record(value);
  return typeof row.id === "string" && row.id && typeof row.type === "string"
    ? { id: row.id, type: row.type, attributes: record(row.attributes), relationships: record(row.relationships) } : undefined;
}

/** The id a to-one relationship points at, if it points at anything. */
export function relatedId(row: AppleResource, name: string): string | undefined {
  return text(record(record(row.relationships[name]).data).id) || undefined;
}

/** The ids a to-many relationship lists; empty unless the response included it. */
export function relatedIds(row: AppleResource, name: string): string[] {
  const data = record(row.relationships[name]).data;
  return (Array.isArray(data) ? data : []).flatMap((item) => text(record(item).id) || []);
}

export const relation = (type: string, id: string) => ({ data: { type, id } });

/** A digest may authorize a write only from complete, unambiguous JSON:API linkage.
 * Both public API relationship documents and embedded web relationships use this boundary.
 * A next page or a larger provider total is evidence of a partial snapshot, never an empty remainder.
 */
export function appleRelationshipSnapshot(value: unknown): unknown {
  const relationship = record(value), data = relationship.data;
  const incomplete = () => new ProviderRequestError(502,
    "Apple did not return a complete, unambiguous relationship snapshot; inspect the full relationship before planning a write");
  const object = (value: unknown) => value !== null && typeof value === "object" && !Array.isArray(value);
  if ([relationship.links, relationship.meta, record(relationship.meta).paging].some(value => value !== undefined && !object(value))) throw incomplete();
  if (!Object.hasOwn(relationship, "data") || record(relationship.links).next != null) throw incomplete();
  const rows = data === null ? [] : Array.isArray(data) ? data : [data];
  const total = record(record(relationship.meta).paging).total;
  if (total !== undefined && (typeof total !== "number" || !Number.isSafeInteger(total) || total !== rows.length)) throw incomplete();
  const seen = new Set<string>();
  for (const item of rows) {
    const row = record(item);
    if (typeof row.type !== "string" || !/^[A-Za-z][A-Za-z0-9]{0,99}$/u.test(row.type) ||
        typeof row.id !== "string" || !/^[A-Za-z0-9][A-Za-z0-9._~-]{0,199}$/u.test(row.id)) throw incomplete();
    const key = `${row.type}:${row.id}`;
    if (seen.has(key)) throw incomplete();
    seen.add(key);
  }
  return data;
}

/** PKCS#8 bytes from the `.p8` file as pasted: with or without line breaks, or the whole file in base64. */
function privateKeyBytes(value: string): ArrayBuffer {
  let bytes = pemPrivateKeyBytes(value);
  if (new TextDecoder().decode(bytes.slice(0, 10)) === "-----BEGIN") bytes = pemPrivateKeyBytes(new TextDecoder().decode(bytes));
  return bytes;
}

async function bearer(credentials: Credentials, nowSeconds: number): Promise<string> {
  const keyId = credentials.keyId?.trim() ?? "";
  const issuerId = credentials.issuerId?.trim() ?? "";
  if (!/^[A-Z0-9]{8,20}$/u.test(keyId) || !credentials.privateKey || (issuerId && !/^[0-9a-f-]{36}$/iu.test(issuerId))) {
    throw new ConnectorRemedy(401, "Save the App Store Connect API key first: Key ID, the .p8 private key, and the Issuer ID for a team key");
  }
  let key: CryptoKey;
  try {
    key = await crypto.subtle.importKey("pkcs8", privateKeyBytes(credentials.privateKey),
      { name: "ECDSA", namedCurve: "P-256" }, false, ["sign"]);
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

/** Apple's `errors`, with the checks a refused submission lists under `meta.associatedErrors`. */
function appleProblem(payload: Record<string, unknown>, quiet: boolean): string | undefined {
  const errors = (Array.isArray(payload.errors) ? payload.errors : []).map(record);
  if (quiet) return errors.map((error) => text(error.code)).filter(Boolean).slice(0, 3).join("; ") || undefined;
  const lines = errors.flatMap((error) => [text(error.detail) || text(error.title) || text(error.code),
    ...Object.values(record(record(error.meta).associatedErrors)).flatMap((list) => Array.isArray(list) ? list : [])
      .map((related) => text(record(related).detail) || text(record(related).title))]).filter(Boolean);
  return lines.length ? oneLine([...new Set(lines)].join("; "), MAX_PROBLEM) : undefined;
}

function apiUrl(path: string, query: Record<string, string> = {}): URL {
  let url: URL;
  try { url = new URL(path, ORIGIN); } catch { throw new ProviderRequestError(502, "App Store Connect returned an invalid link"); }
  if (url.origin !== ORIGIN || !/^\/v[1-9]\//u.test(url.pathname) || url.username || url.password || url.hash) {
    throw new ProviderRequestError(502, "App Store Connect returned a link outside its API");
  }
  for (const [name, value] of Object.entries(query)) url.searchParams.set(name, value);
  return url;
}

function encodeApplePageCursor(target: URL): string | undefined {
  if (!target.search || target.search.length > MAX_CURSOR_BYTES) return undefined;
  return base64UrlEncodeValue(target.search);
}

function decodeApplePageCursor(cursor: string): string {
  if (!CURSOR_TOKEN.test(cursor)) throw new ProviderRequestError(400, "Invalid App Store Connect pagination cursor");
  let decoded: string;
  try {
    decoded = base64UrlDecode(cursor);
  } catch {
    throw new ProviderRequestError(400, "Invalid App Store Connect pagination cursor");
  }
  if (!decoded.startsWith("?") || decoded.length > MAX_CURSOR_BYTES || /[\r\n#]/u.test(decoded)) {
    throw new ProviderRequestError(400, "Invalid App Store Connect pagination cursor");
  }
  return decoded;
}

/**
 * Shared bounded JSON:API collection paginator for both public API (`AppStoreConnectApi`)
 * and website `iris` endpoints (`WebSession`). Enforces origin, exact pathname, optional
 * `filter[...]` preservation, cycle detection, row validation, and an explicit complete vs
 * partial (`incomplete`, `next`, `cursor`) contract.
 */
export async function paginateAppleCollection(input: {
  origin: string;
  readPage: (url: URL, pageIndex: number) => Promise<Record<string, unknown>>;
  path: string;
  query?: Record<string, string>;
  options?: ApplePaginationOptions;
}): Promise<ApplePreviewCollection> {
  const { origin, readPage, path, query = {}, options = {} } = input;
  const pageLabel = options.pageLabel ?? "page";
  const validateUrl = (raw: string): URL => {
    let parsed: URL;
    try { parsed = new URL(raw, origin); } catch {
      throw new ProviderRequestError(502, `App Store Connect returned an invalid ${pageLabel} link`);
    }
    if (parsed.origin !== origin || parsed.username || parsed.password || parsed.hash) {
      throw new ProviderRequestError(502, `App Store Connect returned a ${pageLabel} outside its API`);
    }
    return parsed;
  };
  const initial = validateUrl(path);
  for (const [name, value] of Object.entries(query)) initial.searchParams.set(name, value);
  const checkScope = (target: URL) => {
    if (target.pathname !== initial.pathname) {
      throw new ProviderRequestError(502, `App Store Connect returned a ${pageLabel} outside this collection`);
    }
    if (options.preserveFilters && Object.entries(query).some(([key, value]) =>
        key.startsWith("filter[") && target.searchParams.get(key) !== value)) {
      throw new ProviderRequestError(502, `App Store Connect returned a ${pageLabel} outside this relationship`);
    }
  };
  let nextUrl: URL | undefined = initial;
  if (options.cursor) {
    const search = decodeApplePageCursor(options.cursor);
    nextUrl = validateUrl(`${initial.pathname}${search}`);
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
    included.push(...(Array.isArray(response.included) ? response.included : []).flatMap((row) => appleResource(row) ?? []));
    const rawLink = record(response.links).next;
    if (rawLink !== undefined && rawLink !== null && typeof rawLink !== "string") {
      throw new ProviderRequestError(502, `App Store Connect returned an invalid ${pageLabel} link`);
    }
    const link = text(rawLink);
    if (!link) { nextUrl = undefined; break; }
    const target = validateUrl(link);
    checkScope(target);
    if (visited.has(target.toString())) throw new ProviderRequestError(502, `App Store Connect repeated a ${pageLabel}`);
    nextUrl = target;
  }
  const next = nextUrl?.toString();
  const cursor = nextUrl ? encodeApplePageCursor(nextUrl) : undefined;
  return { rows, included, incomplete: Boolean(next), ...(next ? { next } : {}), ...(cursor ? { cursor } : {}) };
}

export function appStoreConnect(credentials: Credentials, now: () => number = Date.now): AppStoreConnectApi {
  /* One token serves every call of an action; it outlives the action by minutes at most. */
  let authorization: Promise<string> | undefined;
  let authenticated = false;
  const request: AppStoreConnectApi["request"] = async (path, init = {}) => {
    const method = init.method ?? "GET";
    for (let attempt = 0; ; attempt += 1) {
      authorization ??= bearer(credentials, Math.floor(now() / 1_000));
      let problem: string | undefined;
      try {
        const response = await providerJson(apiUrl(path, init.query), { method, maxBytes: MAX_LIST_BYTES,
          ...(init.timeoutMs !== undefined ? { timeoutMs: init.timeoutMs } : {}),
          headers: { authorization: await authorization, ...(init.accept ? { accept: init.accept } : {}) },
          ...(init.data === undefined ? {} : { json: { data: init.data, ...(init.included ? { included: init.included } : {}) } }),
          describeError: (payload) => problem = appleProblem(payload, init.quiet === true) });
        authenticated = true;
        return response;
      } catch (error) {
        if (!(error instanceof ProviderRequestError)) throw error;
        /* A transient edge 401 after this session already authenticated re-signs once for idempotent GETs (XMATRIX-HUB-FZ). */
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
    paginateAppleCollection({ origin: ORIGIN, path, query, options, readPage: (url) => request(url.toString()) });
  return {
    request,
    async report(path, query, accept = "application/a-gzip") {
      authorization ??= bearer(credentials, Math.floor(now() / 1_000));
      const signal = AbortSignal.timeout(REPORT_TIMEOUT_MS);
      const response = await fetch(apiUrl(path, query), { redirect: "manual", signal,
        headers: { authorization: await authorization, accept, "user-agent": "xMatrix-Connectors" } });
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
      const gzipped = bytes[0] === 0x1f && bytes[1] === 0x8b;
      if (!gzipped) return new TextDecoder().decode(bytes);
      const inflated = new Response(new Blob([bytes]).stream().pipeThrough(new DecompressionStream("gzip")));
      return new TextDecoder().decode(await readBoundedStream(inflated.body, MAX_REPORT_BYTES * 8,
        () => new ProviderRequestError(502, "App Store Connect report is too large"), signal));
    },
    async listComplete(path, query = {}, options = {}) {
      const result = await paginate(path, query, { pages: options.pages ?? MAX_PAGES });
      if (result.incomplete) {
        throw new ProviderRequestError(409, options.incompleteMessage ?? "Apple returned more items than this action can inspect; nothing was changed");
      }
      return { rows: result.rows, included: result.included };
    },
    listPreview(path, query = {}, pagesOrOptions) {
      const options = typeof pagesOrOptions === "number" ? { pages: pagesOrOptions } : (pagesOrOptions ?? {});
      return paginate(path, query, options);
    },
  };
}

/**
 * The one app with this bundle ID that the key can see. Bundle IDs compare
 * without case: a Channel's source is lower case, and Apple's own filter may
 * not be, so a miss is retried against the key's whole app list.
 */
export async function appleApp(api: AppStoreConnectApi, bundleId: string): Promise<AppleResource> {
  const query = { "fields[apps]": "name,bundleId,sku,primaryLocale,contentRightsDeclaration", limit: "200" };
  const named = (rows: AppleResource[]) => rows.filter((app) => text(app.attributes.bundleId).toLowerCase() === bundleId.toLowerCase());
  let apps = named((await api.listComplete("/v1/apps", { ...query, "filter[bundleId]": bundleId })).rows);
  if (!apps.length) apps = named((await api.listComplete("/v1/apps", query)).rows);
  if (apps.length !== 1) {
    throw new ProviderRequestError(404, `${bundleId} is not an app this API key can see; create the app record in App Store Connect first`);
  }
  return apps[0]!;
}

/** Freezes a resolved App Store Connect app identity + preview for approval-time TOCTOU checks. */
export function freezeAppleAppInput(
  app: AppleResource,
  input: Record<string, string>,
  extraPreview: Record<string, string> = {},
): Record<string, string> {
  const bundleId = text(app.attributes.bundleId) || input.app!;
  const appName = oneLine(text(app.attributes.name), 120) || input.app!;
  return {
    ...input,
    frozenAppId: app.id,
    frozenBundleId: bundleId,
    preview: JSON.stringify({
      app: `${appName} (${bundleId})`,
      appleAppId: app.id,
      ...extraPreview,
    }),
  };
}

/** Check: the key signs a token Apple accepts. No app is needed yet. */
export async function verifyAppStoreConnect(credentials: Credentials): Promise<void> {
  const response = await requestAppleOperation(appStoreConnect(credentials), "apps_getCollection", { query: { "fields[apps]": ["bundleId"], limit: 1 } });
  if (!Array.isArray(response.data)) throw new ProviderRequestError(502, "App Store Connect did not return an app list");
}

export const APP_STORE_CONNECT_SUBSCRIPTIONS: ConnectorSubscriptionSync = {
  async sync({ env, spaceId, credentials, source, subscribed }) {
    /* `*` routes webhooks the team configured itself; it registers nothing. */
    if (source === "*") return undefined;
    const origin = env.HUB_URL?.trim();
    if (!origin || !credentials.ingressKey) throw new ProviderRequestError(503, "App Store Connect ingress is not configured");
    const api = appStoreConnect(credentials);
    const app = await appleApp(api, source);
    const hooks = (await api.listComplete(`/v1/apps/${encodeURIComponent(app.id)}/webhooks`,
      { "fields[webhooks]": "enabled,eventTypes,name,url", limit: "50" })).rows.filter((hook) => text(hook.attributes.name) === webhookName(spaceId));
    const remove = (hook: AppleResource) => api.request(`/v1/webhooks/${encodeURIComponent(hook.id)}`, { method: "DELETE" });
    if (!subscribed) {
      for (const hook of hooks) await remove(hook);
      return undefined;
    }
    if (!credentials.webhookSecret) throw new ProviderRequestError(409, "The connection has no webhook secret; save its credentials again");
    /* The app rides in the URL: Apple's payload names a version or a build, never the app. */
    const url = new URL(connectorIngressUrl(origin, "appstoreconnect", spaceId, credentials.ingressKey));
    url.searchParams.set("app", text(app.attributes.bundleId).toLowerCase());
    if (/^\d{1,20}$/u.test(app.id)) url.searchParams.set("id", app.id);
    const attributes = { enabled: true, eventTypes: WEBHOOK_EVENTS, name: webhookName(spaceId), secret: credentials.webhookSecret, url: url.toString() };
    const [current, ...duplicates] = hooks;
    for (const hook of duplicates) await remove(hook);
    /* An existing webhook takes the current URL and secret, so a regenerated secret heals on the next subscribe. */
    if (current) await api.request(`/v1/webhooks/${encodeURIComponent(current.id)}`, { method: "PATCH", data: { type: "webhooks", id: current.id, attributes } });
    else await api.request("/v1/webhooks", { method: "POST", data: { type: "webhooks", attributes, relationships: { app: relation("apps", app.id) } } });
    return undefined;
  },
};
