import { readBoundedStream, stripHtmlTags } from "@xmatrix/protocol";
import {
  appStoreConnect, appleApp, BUNDLE_ID, freezeAppleAppInput, paginateAppleCollection,
  type AppleCollection, type ApplePaginationOptions, type ApplePreviewCollection, type AppleResource, type AppStoreConnectApi,
} from "./app-store-connect-api";
import { cell } from "./actions/google-report";
import { record, text } from "./event-format";
import { ConnectorRemedy, ProviderRequestError } from "./http";
import type { ConnectorAction, ConnectorActionContext, ConnectorActionResult, ConnectorActionStatement } from "./provider";

const ORIGIN = "https://appstoreconnect.apple.com";
const TIMEOUT_MS = 15_000;
const MAX_BYTES = 2 * 1024 * 1024;
const COOKIE_NAME = /^[A-Za-z0-9!#$%&'*+.^_`|~-]{1,128}$/u;
const RENEW = { kind: "credential", field: "webSession" } as const;
const EXPIRED = "The App Store Connect web session is missing or has expired; sign in again under Apps → App Store Connect → Credentials (Sign in to App Store Connect in the xMatrix app)";
const ALLOWED_PATH = /^\/(iris\/v1|olympus\/v1|WebObjects\/iTunesConnect\.woa\/ra\/paymentConsolidation)\//u;
const VENDOR_NUMBER = /^\d{6,12}$/u;

export function parseCookies(header: string): Map<string, string> {
  const cookies = new Map<string, string>();
  for (const part of header.replace(/^\s*cookie:\s*/iu, "").split(";")) {
    const index = part.indexOf("=");
    const name = part.slice(0, index).trim(), value = part.slice(index + 1).trim();
    if (index > 0 && COOKIE_NAME.test(name) && !/[\s;,\\]/u.test(value) && value.length <= 4_096) cookies.set(name, value);
  }
  return cookies;
}

const cookieHeader = (cookies: Map<string, string>) => [...cookies].map(([n, v]) => `${n}=${v}`).join("; ");

function setCookies(headers: Headers): string[] {
  const reader = headers as Headers & { getSetCookie?: () => string[]; getAll?: (name: string) => string[] };
  if (typeof reader.getSetCookie === "function") return reader.getSetCookie();
  if (typeof reader.getAll === "function") return reader.getAll("set-cookie");
  return headers.get("set-cookie") ? [headers.get("set-cookie")!] : [];
}

export function applySetCookies(cookies: Map<string, string>, lines: string[], now = Date.now()): boolean {
  let changed = false;
  for (const line of lines) {
    const [pair = "", ...attributes] = line.split(";"), index = pair.indexOf("=");
    const name = pair.slice(0, index).trim(), value = pair.slice(index + 1).trim();
    if (index <= 0 || !COOKIE_NAME.test(name) || /[\s,\\]/u.test(value)) continue;
    const gone = !value || attributes.some(attr => {
      const [key = "", setting = ""] = attr.split("=").map(p => p.trim());
      return (/^max-age$/iu.test(key) && Number(setting) <= 0) || (/^expires$/iu.test(key) && Date.parse(setting) <= now);
    });
    if (gone) changed = cookies.delete(name) || changed;
    else if (cookies.get(name) !== value) { cookies.set(name, value); changed = true; }
  }
  return changed;
}

function websiteProblem(payload: unknown): string | undefined {
  const errors = (Array.isArray(record(payload).errors) ? record(payload).errors as unknown[] : []).map(record);
  const lines = [...new Set(errors.map(e => text(e.detail) || text(e.title) || text(e.code)).filter(Boolean))];
  return lines.length ? lines.join("; ").replace(/\s+/gu, " ").slice(0, 600) : undefined;
}

export function webSession(context: Pick<ConnectorActionContext, "credentials" | "saveCredentials" | "authorizeWrite">) {
  const cookies = parseCookies(context.credentials.webSession ?? "");
  let changed = false;
  const call = async (
    method: "GET" | "POST" | "PATCH" | "DELETE", path: string, query: Record<string, string>,
    body?: Record<string, unknown>, quiet = false,
  ): Promise<Record<string, unknown>> => {
    if (!cookies.size) throw new ConnectorRemedy(401, EXPIRED, RENEW);
    const url = new URL(path, ORIGIN);
    if (url.origin !== ORIGIN || url.username || url.password || url.hash || !ALLOWED_PATH.test(url.pathname)) {
      throw new ProviderRequestError(502, "App Store Connect returned a link outside its website API");
    }
    for (const [name, value] of Object.entries(query)) url.searchParams.set(name, value);
    if (method !== "GET") await context.authorizeWrite?.();
    const signal = AbortSignal.timeout(TIMEOUT_MS);
    const response = await fetch(url, {
      method, redirect: "manual", signal,
      headers: {
        cookie: cookieHeader(cookies), accept: "application/json", "x-requested-with": "XMLHttpRequest",
        "x-csrf-itc": "[asc-ui]", origin: ORIGIN, referer: `${ORIGIN}/`, "user-agent": "xMatrix-Connectors",
        ...(body ? { "content-type": "application/json" } : {}),
      },
      ...(body ? { body: JSON.stringify(body) } : {}),
    });
    changed = applySetCookies(cookies, setCookies(response.headers)) || changed;
    if (response.status === 401 || (response.status >= 300 && response.status < 400)) {
      await response.body?.cancel();
      throw new ConnectorRemedy(401, EXPIRED, RENEW);
    }
    let bytes: Uint8Array;
    try { bytes = await readBoundedStream(response.body, MAX_BYTES, () => new Error("response exceeds size limit"), signal); }
    catch { throw new ProviderRequestError(502, "App Store Connect's answer could not be read within its size limit"); }
    if (response.status === 204 || (response.ok && !bytes.byteLength && method !== "GET")) return {};
    let payload: unknown;
    try { payload = JSON.parse(new TextDecoder().decode(bytes)); } catch { payload = undefined; }
    const problem = response.ok ? undefined : websiteProblem(payload);
    if (response.status === 403 && !problem) throw new ConnectorRemedy(401, EXPIRED, RENEW);
    if (!response.ok || !payload || typeof payload !== "object") {
      throw new ProviderRequestError(response.ok ? 502 : response.status, response.ok
        ? "App Store Connect did not answer with JSON; the website may have changed"
        : `App Store Connect's website returned ${response.status}${problem && !quiet ? `: ${problem}` : ""}`);
    }
    return payload as Record<string, unknown>;
  };
  const listPreview = (path: string, query: Record<string, string> = {}, options: ApplePaginationOptions = {}): Promise<ApplePreviewCollection> =>
    paginateAppleCollection({ origin: ORIGIN, path, query, options, readPage: url => call("GET", url.toString(), {}) });
  return {
    read: (path: string, query: Record<string, string> = {}) => call("GET", path, query),
    listPreview,
    async listComplete(path: string, query: Record<string, string> = {}, options: ApplePaginationOptions = {}): Promise<AppleCollection> {
      const result = await listPreview(path, query, options);
      if (result.incomplete) {
        throw new ProviderRequestError(options.incompleteStatus ?? 502,
          options.incompleteMessage ?? "Apple returned more items than this action can inspect; nothing was changed");
      }
      return { rows: result.rows, included: result.included };
    },
    send: (method: "POST" | "PATCH" | "DELETE", path: string, body?: Record<string, unknown>) => call(method, path, {}, body),
    sendPrivate: (method: "POST" | "PATCH" | "DELETE", path: string, body: Record<string, unknown>) => call(method, path, {}, body, true),
    async settle(): Promise<void> {
      if (changed && cookies.size && context.saveCredentials) await context.saveCredentials({ webSession: cookieHeader(cookies) }).catch(() => undefined);
    },
  };
}

export type WebSession = ReturnType<typeof webSession>;

export const appOnly = (statement: ConnectorActionStatement) =>
  BUNDLE_ID.test(statement.target) && !statement.text.trim() ? { app: statement.target } : "name an app by its bundle ID: <com.example.app>";

export function appWebAction(
  effect: "read" | "write",
  parse: ConnectorAction["parse"],
  run: (session: WebSession, app: AppleResource, input: Record<string, string>, api: AppStoreConnectApi) => Promise<ConnectorActionResult>,
  prepare?: (app: AppleResource, input: Record<string, string>, api: AppStoreConnectApi) => Promise<Record<string, string>>,
): ConnectorAction {
  const effectivePrepare = prepare ?? (effect === "write" ? async (app: AppleResource, input: Record<string,
    string>) => freezeAppleAppInput(app, input) : undefined);
  return {
    effect, requires: ["webSession", "keyId", "privateKey"], parse,
    ...(effectivePrepare ? {
      async prepare({ credentials }, input) {
        const api = appStoreConnect(credentials);
        return effectivePrepare(await appleApp(api, input.app!), input, api);
      },
    } : {}),
    async execute(context, input) {
      const api = appStoreConnect(context.credentials), app = await appleApp(api, input.app!);
      if (input.frozenAppId && app.id !== input.frozenAppId) {
        throw new ProviderRequestError(409, `Target app ${input.app} resolved to a different Apple ID (${app.id}) than approved (${input.frozenAppId}); submit a fresh approval request`);
      }
      const session = webSession(context);
      try { return await run(session, app, input, api); } finally { await session.settle(); }
    },
  };
}

export function plainText(html: string): string {
  return stripHtmlTags(html.replace(/<(br|\/p|\/div|\/li)\b[^>]*>/giu, "\n"), " ")
    .replace(/&nbsp;/gu, " ").replace(/&lt;/gu, "<").replace(/&gt;/gu, ">").replace(/&quot;/gu, "\"").replace(/&#39;|&apos;/gu, "'").replace(/&amp;/gu, "&")
    .split("\n").map(line => line.replace(/\s+/gu, " ").trim()).filter(Boolean).join("\n");
}

function extractVendorNumbers(value: unknown, key = ""): string[] {
  if (Array.isArray(value)) return [...new Set(value.flatMap(item => extractVendorNumbers(item, key)))];
  if (value && typeof value === "object") {
    return [...new Set(Object.entries(value).flatMap(([name, item]) => extractVendorNumbers(item, /vendor/iu.test(name) ? name : key)))];
  }
  const num = typeof value === "number" ? String(value) : typeof value === "string" ? value.trim() : "";
  return key && VENDOR_NUMBER.test(num) ? [num] : [];
}

export async function sapVendorNumbers(session: WebSession, providerId: unknown): Promise<string[]> {
  const id = text(providerId) || (typeof providerId === "number" ? String(providerId) : "");
  return /^\d{1,20}$/u.test(id)
    ? extractVendorNumbers(await session.read(`/WebObjects/iTunesConnect.woa/ra/paymentConsolidation/providers/${id}/sapVendorNumbers`))
    : [];
}

export async function discoverAppStoreVendorNumber(webSessionHeader: string): Promise<string | undefined> {
  if (!webSessionHeader.trim()) return undefined;
  const session = webSession({ credentials: { webSession: webSessionHeader } });
  try {
    const found = await sapVendorNumbers(session, record((await session.read("/olympus/v1/session")).provider).providerId);
    return found.length === 1 ? found[0] : undefined;
  } catch { return undefined; }
}

export const APP_STORE_CONNECT_WEB_ACTIONS: Record<string, ConnectorAction> = {
  web_session: {
    effect: "read", requires: ["webSession"],
    parse: statement => statement.target === "*" && !statement.text.trim() ? {} : "use @appstoreconnect:web_session:*",
    async execute(context) {
      const session = webSession(context);
      try {
        const info = await session.read("/olympus/v1/session"), user = record(info.user), provider = record(info.provider);
        let savedVendor = "";
        if (!context.credentials.vendorNumber?.trim() && context.saveCredentials) {
          const found = await sapVendorNumbers(session, provider.providerId).catch(() => []);
          if (found.length === 1) {
            savedVendor = found[0]!;
            await context.saveCredentials({ vendorNumber: savedVendor }).catch(() => { savedVendor = ""; });
          }
        }
        return {
          summary: `The App Store Connect web session works: signed in as ${cell(user.fullName) || "an Apple ID"}, team ${cell(provider.name) || "?"}. `
            + (savedVendor ? `Saved vendor number ${savedVendor} automatically for sales and finance reports. ` : "")
            + "Apple keeps it a day to a month; when it lapses, review_messages says so.",
        };
      } finally { await session.settle(); }
    },
  },
};
