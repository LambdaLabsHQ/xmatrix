import { sha256Hex, utf8ByteLength } from "@xmatrix/protocol";
import { ConnectorRemedy, providerJson, providerUrl, ProviderRequestError } from "./http";
import { oneLine, parseJsonObject, record, text } from "./event-format";
import type { ConnectorAction, ConnectorActionContext, ConnectorActionResult, ConnectorActionStatement, ConnectorSubscriptionSync } from "./provider";
import { connectorIngressUrl } from "./credentials";
import { quoteRetrievedText, requireText, titleAndBody } from "./actions/common";
import { CLOUDFLARE_ACCOUNT_ID, cloudflareSource } from "./cloudflare-events";
import { addCloudflareLogin, parseCloudflareLogins, type CloudflareAccountRef } from "./cloudflare-logins";

const SCRIPT = /^[a-z0-9][a-z0-9_-]{0,62}$/u;
const SECRET_NAME = /^[A-Za-z_][A-Za-z0-9_]{0,127}$/u;
const EMAIL_ADDRESS = /^[^\s@<>(),;:"\\[\]]+@[^\s@<>(),;:"\\[\]]+\.[^\s@<>(),;:"\\[\]]+$/u;
const DOMAIN = /^(?:[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?\.)+[a-z]{2,24}$/u;
const DNS_TYPE = /^(?:A|AAAA|CNAME|TXT|MX|NS|CAA)$/u;
const DNS_LABEL = /^(?:@|\*|[a-z0-9_](?:[a-z0-9_-]{0,61}[a-z0-9_])?(?:\.[a-z0-9_](?:[a-z0-9_-]{0,61}[a-z0-9_])?)*)$/u;
const PROXIABLE = new Set(["A", "AAAA", "CNAME"]);
const DATABASE = /^[A-Za-z0-9][A-Za-z0-9_-]{0,63}$/u;
const UUID_RE = /^[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12}$/u;
const MAX_SECRET_BYTES = 4_096, MAX_EMAIL_ADDRESS = 254, DNS_CONTENT = 2_048, MAX_WINDOW_MINUTES = 7 * 24 * 60;
const LOG_GROUPS = 10, MAX_SQL = 4_000, QUERY_ROWS = 50, QUERY_CELL = 120, QUERY_OUTPUT = 6_000, QUERY_JSON_STRING = 2_000;
const MAX_PAGES = 100, D1_QUERY_TIMEOUT_MS = 35_000;

const D1_GRANT = "D1 read access";
const ACCESS_GRANT = "zone, DNS and registrar access";
const WORKERS_GRANT = "Workers script edit access";
const EMAIL_SENDING_GRANT = "Email Sending write access";
const ZONE_GRANT = "Zone Settings Read and Write access";
const CF_REQUIRES = ["logins|oauthToken|apiToken"] as const;

const destinationName = (spaceId: string) => `xMatrix · ${spaceId}`;
const policyName = (alertType: string, spaceId: string) => `xMatrix · ${alertType} · ${spaceId}`;
const dashUrl = (account: string, suffix = "") => `https://dash.cloudflare.com/${account}${suffix ? `/${suffix}` : ""}`;
const workerDash = (account: string, script: string, page: string) => dashUrl(account, `workers/services/view/${script}/production/${page}`);
const withLines = (head: string, lines: readonly string[]) => head + (lines.length ? `\n${quoteRetrievedText(lines.join("\n"))}` : "");
const asArray = (value: unknown): unknown[] => Array.isArray(value) ? value : [];
const recordList = (value: unknown): Record<string, unknown>[] => asArray(value).map(record);
const stringList = (value: unknown): string[] => asArray(value).map(text).filter(Boolean);
const emailAddress = (raw: string): string | undefined => {
  const value = raw.trim();
  return value.length <= MAX_EMAIL_ADDRESS && EMAIL_ADDRESS.test(value) ? value : undefined;
};

type Credentials = Readonly<Record<string, string>>;
type ZoneInput = Record<string, string>;
type DnsOperation = "list" | "update" | "upsert" | "delete";
interface Login { token: string; label: string }
export interface CloudflareTarget { account: string; name: string; token: string; tokens: string[]; labels: string[] }

function logins(credentials: Credentials): Login[] {
  const list: Login[] = parseCloudflareLogins(credentials.logins).map((l) => ({
    token: l.accessToken, label: `connected ${l.connectedAt.slice(0, 10)}`,
  }));
  if (credentials.oauthToken) list.push({ token: credentials.oauthToken, label: "connected before logins were listed" });
  if (credentials.apiToken) list.push({ token: credentials.apiToken, label: "the pasted API token" });
  if (!list.length) throw new ConnectorRemedy(401, "Connect Cloudflare first", { kind: "reconnect" });
  return list;
}

async function cloudflarePayload(
  token: string, path: string, init: RequestInit & { json?: unknown; timeoutMs?: number } = {},
): Promise<Record<string, unknown>> {
  const payload = await providerJson(providerUrl("https://api.cloudflare.com/client/v4/", path), {
    ...init, headers: { authorization: `Bearer ${token}` },
  });
  if (payload.success !== true) {
    const errors = recordList(payload.errors);
    const reasons = errors.map((e) => text(e.message)).filter(Boolean);
    const denied = errors.some((e) => [10000, 9109].includes(Number(e.code)));
    throw new ProviderRequestError(
      denied ? 403 : 502,
      `Cloudflare refused the request${reasons.length ? `: ${reasons.join("; ").slice(0, 300)}` : ""}`,
      "provider_status",
    );
  }
  return payload;
}

const cloudflare = async (token: string, path: string, init: RequestInit & { json?: unknown; timeoutMs?: number } = {}) =>
  (await cloudflarePayload(token, path, init)).result;

async function cloudflareList(token: string, path: string, perPage: number): Promise<Record<string, unknown>[]> {
  const items: Record<string, unknown>[] = [];
  const sep = path.includes("?") ? "&" : "?";
  for (let page = 1; page <= MAX_PAGES; page++) {
    const payload = await cloudflarePayload(token, `${path}${sep}page=${page}&per_page=${perPage}`);
    if (!Array.isArray(payload.result)) throw new ProviderRequestError(502, "Cloudflare did not return a list");
    const result = payload.result.map(record);
    items.push(...result);
    const pages = Number(record(payload.result_info).total_pages);
    if (Number.isFinite(pages) ? page >= pages : result.length < perPage) return items;
  }
  throw new ProviderRequestError(502, "Cloudflare did not finish listing");
}

export async function cloudflareAccounts(token: string): Promise<CloudflareAccountRef[]> {
  return (await cloudflareList(token, "accounts", 50))
    .map((a) => ({ id: text(a.id).toLowerCase(), name: text(a.name) }))
    .filter((a) => CLOUDFLARE_ACCOUNT_ID.test(a.id));
}

async function reach(credentials: Credentials): Promise<{ targets: CloudflareTarget[]; refused?: string }> {
  const found = new Map<string, CloudflareTarget>();
  let refused: string | undefined;
  for (const login of logins(credentials)) {
    const accounts = await cloudflareAccounts(login.token).catch((error: unknown) => {
      if (!(error instanceof ProviderRequestError)) throw error;
      refused ??= error.message;
      return [];
    });
    for (const account of accounts) {
      const known = found.get(account.id);
      if (known) {
        known.tokens.push(login.token);
        known.labels.push(login.label);
      } else {
        found.set(account.id, { account: account.id, name: account.name, token: login.token, tokens: [login.token], labels: [login.label] });
      }
    }
  }
  return { targets: [...found.values()], ...(refused ? { refused } : {}) };
}

export async function cloudflareTarget(credentials: Credentials, named?: string): Promise<CloudflareTarget> {
  const { targets: reached, refused } = await reach(credentials);
  const wanted = (named || credentials.accountId?.trim() || "").toLowerCase();
  const hint = refused ? `; a connected login was refused (${refused}), reconnect it in Apps → Cloudflare` : "";
  if (wanted) {
    const target = reached.find((c) => c.account === wanted);
    if (!target) {
      const msg = named
        ? `No connected Cloudflare login reaches account ${wanted}`
        : "This Cloudflare login cannot reach the configured Account ID";
      throw new ProviderRequestError(403, msg + hint);
    }
    return target;
  }
  if (!reached.length && refused) throw new ProviderRequestError(403, `Cloudflare refused every connected login: ${refused}`);
  if (reached.length !== 1) {
    throw new ProviderRequestError(
      400,
      `This Cloudflare connection reaches ${reached.length} accounts; set Account ID on the connection, `
        + "or name one as <account id>/… (list them with @cloudflare:list_accounts:*)",
    );
  }
  return reached[0]!;
}

export async function verifyCloudflare(credentials: Credentials): Promise<void> {
  for (const login of logins(credentials)) {
    if ((await cloudflareAccounts(login.token)).length === 0) throw new ProviderRequestError(403, "This Cloudflare login reaches no account");
  }
  if (credentials.accountId?.trim()) await cloudflareTarget(credentials);
}

export async function cloudflareGrantContext(accessToken: string): Promise<Record<string, string>> {
  const visible = await cloudflareAccounts(accessToken);
  return visible.length === 1 ? { accountId: visible[0]!.id } : {};
}

export async function connectCloudflareLogin(
  stored: Credentials, grant: Readonly<Record<string, string | null>>, actorUserId: string,
): Promise<Record<string, string | null>> {
  const accessToken = grant.oauthToken ?? "";
  if (!accessToken) throw new ProviderRequestError(400, "Cloudflare did not issue a token; restart Connect");
  const legacyAccounts = stored.oauthToken ? await cloudflareAccounts(stored.oauthToken).catch(() => []) : [];
  return addCloudflareLogin(stored, {
    accessToken, refreshToken: grant.oauthRefreshToken ?? "", expiresAt: Number(grant.oauthExpiresAt) || Date.now(),
    accounts: await cloudflareAccounts(accessToken), legacyAccounts, actorUserId,
  });
}

function splitAccount(value: string): { account?: string; rest: string } {
  const slash = value.indexOf("/");
  if (slash < 0) return { rest: value };
  const account = value.slice(0, slash).toLowerCase();
  return CLOUDFLARE_ACCOUNT_ID.test(account) ? { account, rest: value.slice(slash + 1) } : { rest: value };
}

async function destination(target: CloudflareTarget, secret: string | undefined, url: string, spaceId: string): Promise<string> {
  if (!secret) throw new ProviderRequestError(409, "The connection has no webhook secret; reconnect Cloudflare");
  const hooks = `accounts/${target.account}/alerting/v3/destinations/webhooks`;
  const body = { name: destinationName(spaceId), url, secret };
  const listed = await cloudflare(target.token, hooks);
  const existing = text(recordList(listed).find((h) => text(h.url) === url)?.id);
  if (existing) {
    await cloudflare(target.token, `${hooks}/${encodeURIComponent(existing)}`, { method: "PUT", json: body });
    return existing;
  }
  const id = text(record(await cloudflare(target.token, hooks, { method: "POST", json: body })).id);
  if (!id) throw new ProviderRequestError(502, "Cloudflare did not return the webhook destination");
  return id;
}

async function policies(target: CloudflareTarget, alertType: string, spaceId: string) {
  return recordList(await cloudflare(target.token, `accounts/${target.account}/alerting/v3/policies`))
    .filter((p) => text(p.alert_type) === alertType && text(p.name) === policyName(alertType, spaceId));
}

async function removePolicies(target: CloudflareTarget, listed: Record<string, unknown>[]) {
  for (const p of listed) {
    await cloudflare(target.token, `accounts/${target.account}/alerting/v3/policies/${encodeURIComponent(text(p.id))}`, { method: "DELETE" });
  }
}

export const CLOUDFLARE_SUBSCRIPTIONS: ConnectorSubscriptionSync = {
  async sync({ env, spaceId, credentials, source, subscribed }) {
    if (source === "*") return undefined;
    const origin = env.HUB_URL?.trim();
    if (!origin || !credentials.ingressKey) throw new ProviderRequestError(503, "Cloudflare ingress is not configured");
    const { account: named, rest: alertType } = splitAccount(source);
    const target = await cloudflareTarget(credentials, named);
    if (cloudflareSource(credentials, target.account, alertType) !== source) {
      return named ? `${named} is this connection's default account; subscribe to ${alertType}`
        : `this connection has no default account; subscribe to ${target.account}/${alertType} or set Account ID`;
    }
    const current = await policies(target, alertType, spaceId);
    if (!subscribed) {
      await removePolicies(target, current);
      return undefined;
    }
    const groups = record(await cloudflare(target.token, `accounts/${target.account}/alerting/v3/available_alerts`));
    const known = new Set(Object.values(groups).flatMap(recordList).map((a) => text(a.type)).filter(Boolean));
    if (!known.has(alertType)) {
      const examples = [...known].filter((t) => /workers|incident|health|billing|ssl/u.test(t)).slice(0, 6);
      return `${alertType} is not a Cloudflare alert type for this account${examples.length ? ` (e.g. ${examples.join(", ")})` : ""}`;
    }
    const hook = await destination(target, credentials.webhookSecret, connectorIngressUrl(origin, "cloudflare", spaceId, credentials.ingressKey), spaceId);
    if (current.some((p) => recordList(record(p.mechanisms).webhooks).some((i) => text(i.id) === hook))) return undefined;
    await removePolicies(target, current);
    await cloudflare(target.token, `accounts/${target.account}/alerting/v3/policies`, {
      method: "POST",
      json: {
        name: policyName(alertType, spaceId), alert_type: alertType, enabled: true,
        description: "Managed by xMatrix: unsubscribe in xMatrix to remove.",
        mechanisms: { webhooks: [{ id: hook }] }, filters: {},
      },
    });
    return undefined;
  },
};

function workerTarget(statement: { target: string }, usage: string): Record<string, string> | string {
  const { account, rest } = splitAccount(statement.target.trim());
  const script = rest.toLowerCase();
  return SCRIPT.test(script) ? { script, ...(account ? { account } : {}) } : `name a Worker: ${usage}`;
}

async function deployments(target: CloudflareTarget, name: string) {
  const result = record(await cloudflare(target.token, `accounts/${target.account}/workers/scripts/${name}/deployments`));
  return recordList(result.deployments)
    .map((d) => ({
      id: text(d.id), createdOn: text(d.created_on), message: text(record(d.annotations)["workers/message"]),
      versions: recordList(d.versions)
        .map((v) => ({ version_id: text(v.version_id), percentage: Number(v.percentage) }))
        .filter((v) => UUID_RE.test(v.version_id) && v.percentage > 0 && v.percentage <= 100),
    }))
    .filter((d) => d.versions.length > 0)
    .sort((a, b) => b.createdOn.localeCompare(a.createdOn));
}

/* D1 read-only SQL guard: refuses any statement that changes the database before the call. */
const WRITES = /\b(?:INSERT|UPDATE|DELETE|REPLACE\s+INTO|UPSERT|CREATE|DROP|ALTER|ATTACH|DETACH|PRAGMA|VACUUM|REINDEX|ANALYZE|BEGIN|COMMIT|ROLLBACK|SAVEPOINT|RELEASE|TRUNCATE)\b/iu;

function sqlCode(sql: string): string | undefined {
  let code = "";
  for (let at = 0; at < sql.length;) {
    if (sql.startsWith("--", at)) {
      const end = sql.indexOf("\n", at + 2);
      at = end < 0 ? sql.length : end + 1;
      code += " ";
    } else if (sql.startsWith("/*", at)) {
      const end = sql.indexOf("*/", at + 2);
      if (end < 0) return undefined;
      at = end + 2;
      code += " ";
    } else if ("'\"`[".includes(sql[at]!)) {
      const close = sql[at] === "[" ? "]" : sql[at]!;
      at++;
      for (;;) {
        const end = sql.indexOf(close, at);
        if (end < 0) return undefined;
        at = end + 1;
        if (close !== "]" && sql[at] === close) {
          at++;
          continue;
        }
        break;
      }
      code += " _ ";
    } else {
      code += sql[at++]!;
    }
  }
  return code;
}

export function readOnlySql(sql: string): string | undefined {
  const statement = sql.trim();
  if (!statement) return "write a SELECT after the database";
  if (statement.length > MAX_SQL) return `the query is at most ${MAX_SQL} characters`;
  const code = sqlCode(statement);
  if (code === undefined) return "the query has an unterminated quote or comment";
  const bare = code.trim().replace(/;\s*$/u, "");
  if (bare.includes(";")) return "run one statement at a time";
  if (!/^(?:SELECT|WITH|VALUES|EXPLAIN)\b/iu.test(bare)) return "only SELECT, WITH, VALUES or EXPLAIN queries run here";
  if (WRITES.test(bare)) return "the query may only read; it names a statement that changes the database";
  return undefined;
}

async function databaseId(target: CloudflareTarget, token: string, database: string): Promise<{ id: string; name: string }> {
  if (UUID_RE.test(database)) return { id: database, name: database };
  const listed = await cloudflare(token, `accounts/${target.account}/d1/database?name=${encodeURIComponent(database)}&per_page=10`);
  const found = recordList(listed).find((i) => text(i.name) === database);
  if (!found || !UUID_RE.test(text(found.uuid))) throw new ProviderRequestError(404, `Account ${target.account} has no D1 database named ${database}`);
  return { id: text(found.uuid), name: database };
}

function isGrantRefusal(error: unknown): error is ProviderRequestError {
  return error instanceof ProviderRequestError &&
    (error.failureKind === "http_status" || error.failureKind === "provider_status") &&
    (error.status === 401 || error.status === 403);
}

async function granted<T>(target: CloudflareTarget, grant: string, call: (token: string) => Promise<T>): Promise<T> {
  let refusal: ProviderRequestError | undefined;
  for (const token of target.tokens) {
    try { return await call(token); }
    catch (error) {
      if (!isGrantRefusal(error)) throw error;
      refusal ??= error;
    }
  }
  const named = target.labels.join("; ");
  const reaching = target.tokens.length === 1 ? `the 1 connected login that reaches it (${named}) lacks it`
    : `none of the ${target.tokens.length} connected logins that reach it (${named}) holds it`;
  throw new ProviderRequestError(403, `${refusal?.message ?? "Cloudflare refused the request"}. ` +
    `Reconnect Cloudflare in Apps to grant ${grant} on ${oneLine(target.name, 80) || target.account} (${reaching}): ` +
    "sign in as a Cloudflare user of that account, select it on the consent page with full access, " +
    "and check the account allows public OAuth apps (Manage Account → Members → Settings)" +
    (grant === ZONE_GRANT ? ". Zone Settings scopes must be enabled for this OAuth client and Hub, or use a scoped API token" : ""));
}

const namedAccount = (statement: { target: string; text: string }, usage: string): ZoneInput | string => {
  if (statement.text.trim()) return usage;
  const value = statement.target.trim().toLowerCase();
  return value === "*" ? {} : CLOUDFLARE_ACCOUNT_ID.test(value) ? { account: value } : usage;
};

const namedDomain = (statement: { target: string; text: string }, usage: string): ZoneInput | string => {
  if (statement.text.trim()) return usage;
  const { account, rest } = splitAccount(statement.target.trim().toLowerCase());
  return DOMAIN.test(rest) ? { domain: rest, ...(account ? { account } : {}) } : usage;
};

const zonesNamed = (target: CloudflareTarget, name: string) =>
  granted(target, ACCESS_GRANT, (token) => cloudflareList(token, `zones?account.id=${target.account}&name=${encodeURIComponent(name)}`, 20));

const zoneDnsRecords = (target: CloudflareTarget, zoneId: string, filter?: Record<string, string>) => {
  const qs = filter ? `?${new URLSearchParams(filter)}` : "";
  return granted(target, ACCESS_GRANT, (token) => cloudflareList(token, `zones/${zoneId}/dns_records${qs}`, 100));
};

async function hostedZone(credentials: Credentials, account: string | undefined, hostname: string) {
  const target = await cloudflareTarget(credentials, account);
  const labels = hostname.split(".");
  for (let start = 0; start <= labels.length - 2; start++) {
    const name = labels.slice(start).join(".");
    const found = (await zonesNamed(target, name)).find((z) => text(z.name).toLowerCase() === name);
    const id = text(found?.id);
    if (found && CLOUDFLARE_ACCOUNT_ID.test(id)) return { target, zone: { id, name } };
  }
  throw new ProviderRequestError(404, `No Cloudflare zone contains ${hostname}`);
}

const recordName = (zone: string, name: string) => name === "@" || name === zone ? zone : name.endsWith(`.${zone}`) ? name : `${name}.${zone}`;

async function registrarDomains(target: CloudflareTarget): Promise<Record<string, unknown>[]> {
  const items: Record<string, unknown>[] = [];
  let cursor = "";
  for (let page = 0; page < 20; page++) {
    const query = cursor ? `?per_page=50&cursor=${encodeURIComponent(cursor)}` : "?per_page=50";
    const payload = await granted(target, ACCESS_GRANT, (token) => cloudflarePayload(token, `accounts/${target.account}/registrar/registrations${query}`));
    items.push(...recordList(payload.result));
    const info = record(payload.result_info);
    const next = text(info.cursor) || text(record(info.cursors).after);
    if (!next || next === cursor) return items;
    cursor = next;
  }
  return items;
}

async function domainCheck(target: CloudflareTarget, domain: string): Promise<Record<string, unknown>> {
  const checked = record(await granted(target, ACCESS_GRANT, (token) => cloudflare(token, `accounts/${target.account}/registrar/domain-check`, {
    method: "POST", json: { domains: [domain] }, timeoutMs: 20_000,
  })));
  return record(asArray(checked.domains)[0]);
}

function domainPrice(row: Record<string, unknown>) {
  const p = record(row.pricing);
  return { cost: text(p.registration_cost), renewal: text(p.renewal_cost), currency: text(p.currency) || "USD" };
}

function dnsContent(type: string, raw: string): { content: string; priority?: number } {
  if (type !== "MX") return { content: raw };
  const match = raw.match(/^(\d{1,5})\s+(\S+)$/u);
  if (!match) throw new ProviderRequestError(400, "an MX record is <priority> <host>");
  return { content: match[2]!, priority: Number(match[1]) };
}

function boundedJsonValue(value: unknown, depth = 0): unknown {
  if (value == null || typeof value === "boolean") return value ?? null;
  if (typeof value === "number") return Number.isFinite(value) ? value : null;
  if (typeof value === "string") return value.length > QUERY_JSON_STRING ? `${value.slice(0, QUERY_JSON_STRING)}…` : value;
  if (Array.isArray(value)) return depth >= 4 ? "[…]" : value.slice(0, QUERY_ROWS).map((i) => boundedJsonValue(i, depth + 1));
  if (typeof value === "object") {
    return depth >= 4 ? "{…}" : Object.fromEntries(
      Object.entries(value as Record<string, unknown>).slice(0, QUERY_ROWS).map(([k, v]) => [k, boundedJsonValue(v, depth + 1)]),
    );
  }
  return String(value);
}

const cell = (v: unknown) => v == null ? "NULL" : oneLine(typeof v === "object" ? JSON.stringify(v) : String(v), QUERY_CELL).replace(/\t/gu, " ");

function alignedTable(lines: string[][]): string {
  const widths = lines[0]!.map((_, i) => Math.max(...lines.map((l) => l[i]!.length)));
  return lines.map((l) => l.map((v, i) => i === l.length - 1 ? v : v.padEnd(widths[i]!)).join("  ").trimEnd()).join("\n");
}

async function exactZone(credentials: Credentials, input: ZoneInput) {
  const target = await cloudflareTarget(credentials, input.account);
  const matches = (await zonesNamed(target, input.domain!)).filter((i) => text(i.name).toLowerCase() === input.domain);
  const zone = matches[0];
  const id = text(zone?.id);
  if (matches.length !== 1 || !CLOUDFLARE_ACCOUNT_ID.test(id) || (zone?.account !== undefined && record(zone.account).id !== target.account)) {
    throw new ProviderRequestError(404, `Expected one exact Cloudflare zone for ${input.domain} in ${target.account}`);
  }
  return { target, zone: { id, name: input.domain! } };
}

function parseDns(operation: DnsOperation, statement: ConnectorActionStatement): ZoneInput | string {
  const domain = namedDomain({ target: statement.target, text: "" }, "name an exact Cloudflare zone");
  if (typeof domain === "string") return domain;
  const raw = statement.text.trim();
  if (operation === "list" && !raw) return domain;
  const match = raw.match(/^([a-z]+)\s+(\S+)(?:\s+([\s\S]+))?$/iu);
  const type = match?.[1]?.toUpperCase() ?? "", name = match?.[2]?.toLowerCase() ?? "";
  if (!DNS_TYPE.test(type) || !DNS_LABEL.test(name) || recordName(domain.domain!, name).length > 253) {
    return "give a supported record type and name in the zone";
  }
  const input: ZoneInput = { ...domain, type, name };
  let tail = match?.[3] ?? "";
  if (operation === "list") return tail ? "filter records with <TYPE> <name>" : input;
  if (operation === "update" || operation === "delete") {
    const id = tail.split(/\s/u, 1)[0]!.toLowerCase();
    if (!CLOUDFLARE_ACCOUNT_ID.test(id)) return "provide the record ID from list_dns after its type and name";
    input.id = id;
    tail = tail.slice(id.length).trim();
    if (operation === "delete") return tail ? "delete only one record by ID" : input;
  }
  const patch = tail.length <= 3_000 ? parseJsonObject(tail) : undefined;
  if (!patch || !Object.keys(patch).length || Object.keys(patch).some((k) => !["content", "ttl", "priority", "proxied"].includes(k))) {
    return "supply a JSON object with content, ttl, proxied or MX priority";
  }
  const { content, ttl, priority, proxied } = patch;
  if ((content !== undefined || operation === "upsert")
    && (typeof content !== "string" || !content.trim() || content.length > DNS_CONTENT || content.includes("\0") || /[\r\n]/u.test(content)
      || (type !== "TXT" && type !== "CAA" && /\s/u.test(content)))) return "provide valid DNS record content";
  if ((priority !== undefined || (type === "MX" && operation === "upsert"))
    && (type !== "MX" || typeof priority !== "number" || !Number.isInteger(priority) || priority < 0 || priority > 65535)) {
    return "only MX records take a numeric priority from 0 to 65535, required on upsert";
  }
  if (proxied !== undefined && (typeof proxied !== "boolean" || !PROXIABLE.has(type))) {
    return "proxied must be a boolean on an A, AAAA or CNAME record";
  }
  if (ttl !== undefined && ttl !== 1 && (typeof ttl !== "number" || !Number.isInteger(ttl) || ttl < 60 || ttl > 86400 || proxied === true)) {
    return "use ttl 1 for automatic TTL or 60–86400 seconds for DNS only";
  }
  if (proxied === true) patch.ttl = 1;
  return { ...input, change: JSON.stringify(patch) };
}

function parseSetting(statement: ConnectorActionStatement, write: boolean): ZoneInput | string {
  const domain = namedDomain({ target: statement.target, text: "" }, "name an exact Cloudflare zone");
  if (typeof domain === "string") return domain;
  const [setting, value, extra] = statement.text.trim().split(/\s+/u);
  if (!setting || !["http3", "http2", "websockets"].includes(setting) || extra || (write ? value !== "on" && value !== "off" : value !== undefined)) {
    return `choose http3, http2 or websockets${write ? " followed by on or off" : ""}`;
  }
  return { ...domain, setting, ...(value ? { value } : {}) };
}

async function zoneSetting(credentials: Credentials, input: ZoneInput) {
  const { target, zone } = await exactZone(credentials, input);
  const path = `zones/${zone.id}/settings/${input.setting}`;
  const current = record(await granted(target, ZONE_GRANT, (token) => cloudflare(token, path)));
  if (current.id !== input.setting || !["on", "off"].includes(text(current.value)) || typeof current.editable !== "boolean") {
    throw new ProviderRequestError(502, "Cloudflare did not confirm the requested zone setting");
  }
  return { target, zone, path, current };
}

type ZonePlan = {
  target: CloudflareTarget; zone: { id: string; name: string }; grant: string;
  preview: Record<string, string>; previous: unknown;
  request?: { path: string; method: "POST" | "PATCH" | "DELETE"; json?: Record<string, unknown> };
  result: (response?: Record<string, unknown>) => string;
};

async function settingChange(credentials: Credentials, input: ZoneInput): Promise<ZonePlan> {
  const { target, zone, path, current } = await zoneSetting(credentials, input);
  const change = current.value !== input.value;
  if (change && !current.editable) throw new ProviderRequestError(403, "This zone setting is not editable");
  return {
    target, zone, grant: ZONE_GRANT, previous: [current.value, current.modified_on],
    preview: { setting: input.setting!, from: text(current.value), to: input.value! },
    request: change ? { path, method: "PATCH", json: { value: input.value } } : undefined,
    result(response) {
      if (change && (response?.id !== input.setting || response?.value !== input.value)) {
        throw new ProviderRequestError(502, "Cloudflare did not confirm the setting change");
      }
      return `${zone.name} ${input.setting} ${change ? "set to" : "already"} ${input.value}`;
    },
  };
}

async function dnsChange(operation: Exclude<DnsOperation, "list">, credentials: Credentials, input: ZoneInput): Promise<ZonePlan> {
  const { target, zone } = await exactZone(credentials, input);
  const name = recordName(zone.name, input.name!), path = `zones/${zone.id}/dns_records`;
  const matches = await zoneDnsRecords(target, zone.id, { name, type: input.type! });
  for (const item of matches) {
    if (item.type !== input.type || text(item.name).toLowerCase() !== name ||
        !CLOUDFLARE_ACCOUNT_ID.test(text(item.id)) || (item.zone_id !== undefined && item.zone_id !== zone.id)) {
      throw new ProviderRequestError(502, "Cloudflare returned an unexpected DNS record");
    }
  }
  const selected = input.id ? matches.filter((i) => i.id === input.id) : matches;
  if (selected.length > 1) throw new ProviderRequestError(409, "Multiple records match. Use update_dns with a single record ID");
  const current = selected[0];
  if (!current && operation === "update") throw new ProviderRequestError(404, "No matching DNS record for that ID, type and name");
  const id = text(current?.id), deleting = operation === "delete";
  const patch = input.change ? JSON.parse(input.change) as Record<string, unknown> : {};
  if (current?.proxied === true && patch.proxied !== false && patch.ttl !== undefined && patch.ttl !== 1) {
    throw new ProviderRequestError(400, "A proxied record needs automatic TTL. Set proxied to false for a custom TTL");
  }
  const method = deleting ? "DELETE" : current ? "PATCH" : "POST", label = `${input.type} ${name}`;
  const change = deleting ? !!current : !current || Object.entries(patch).some(([k, v]) => current[k] !== v);
  return {
    target, zone, grant: ACCESS_GRANT,
    previous: current ? [id, current.content, current.ttl, current.proxied, current.priority, current.modified_on] : null,
    preview: {
      operation: change ? method : "unchanged", record: label, id: id || input.id || "new",
      ...(input.change ? { changes: input.change } : {}),
    },
    request: change ? {
      method, path: current ? `${path}/${id}` : path,
      ...(deleting ? {} : { json: current ? patch : { type: input.type, name, ttl: 1, ...patch } }),
    } : undefined,
    result(response) {
      if (!change) return `${label} ${id || input.id} ${deleting ? "already absent" : "unchanged"}`;
      const confirmed = text(response?.id);
      if (!CLOUDFLARE_ACCOUNT_ID.test(confirmed) || (current && confirmed !== id) ||
          (!deleting && (response?.type !== input.type || text(response?.name).toLowerCase() !== name))) {
        throw new ProviderRequestError(502, "Cloudflare did not confirm the requested DNS record");
      }
      return `${deleting ? "Deleted" : current ? "Updated" : "Added"} ${label} ${confirmed}`;
    },
  };
}

const cfAction = (
  effect: "read" | "write",
  parse: ConnectorAction["parse"],
  execute: (context: ConnectorActionContext, input: ZoneInput) => Promise<ConnectorActionResult>,
  prepare?: ConnectorAction["prepare"],
): ConnectorAction => ({ effect, requires: CF_REQUIRES, parse, ...(prepare ? { prepare } : {}), execute });

const cfAccountAction = (
  effect: "read" | "write",
  parse: ConnectorAction["parse"],
  run: (target: CloudflareTarget, input: ZoneInput, context: ConnectorActionContext) => Promise<ConnectorActionResult>,
  prepare?: ConnectorAction["prepare"],
): ConnectorAction =>
  cfAction(effect, parse, async (context, input) => run(await cloudflareTarget(context.credentials, input.account), input, context), prepare);

const cfWorkerAction = (
  effect: "read" | "write",
  usage: string,
  page: string,
  parseExtra: ((statement: ConnectorActionStatement, target: Record<string, string>) => Record<string, string> | string) | undefined,
  run: (target: CloudflareTarget, input: ZoneInput, scriptPath: string) => Promise<{ summary: string; data?: Record<string, unknown> }>,
): ConnectorAction => cfAccountAction(effect, (statement) => {
  const target = workerTarget(statement, usage);
  if (typeof target === "string") return target;
  return parseExtra ? parseExtra(statement, target) : target;
}, async (target, input) => ({
  ...await run(target, input, `accounts/${target.account}/workers/scripts/${encodeURIComponent(input.script!)}`),
  url: workerDash(target.account, input.script!, page),
}));

function domainCheckSummary(domain: string, row: Record<string, unknown>, state?: string): string {
  const { cost, renewal, currency } = domainPrice(row);
  if (state) {
    return `${domain}: registration ${state}${cost ? `, ${currency} ${cost} now` : ""}`
      + `${renewal ? `, renews at ${currency} ${renewal}` : ""}, auto-renew on`;
  }
  return `${domain}: ${row.registrable === true ? "registrable" : "not registrable"}`
    + `${text(row.tier) ? ` ${text(row.tier)}` : ""}${text(row.reason) ? ` (${text(row.reason)})` : ""}`
    + `${cost ? `, ${currency} ${cost} to register` : ""}${renewal ? `, ${currency} ${renewal} to renew` : ""}`;
}

function zoneWrite(parse: ConnectorAction["parse"], plan: (credentials: Credentials, input: ZoneInput) => Promise<ZonePlan>): ConnectorAction {
  const resolve = async (credentials: Credentials, input: ZoneInput) => {
    const resolved = await plan(credentials, input);
    const snapshot = await sha256Hex(JSON.stringify([resolved.target.account, resolved.zone.id, resolved.previous, resolved.request]));
    return { ...resolved, snapshot };
  };
  return cfAction("write", parse, async ({ credentials, authorizeWrite }, input) => {
    const { target, zone, snapshot, request, result, grant } = await resolve(credentials, input);
    if (input.snapshot && input.snapshot !== snapshot) throw new ProviderRequestError(409, "Cloudflare state changed. Review the new target before retrying");
    const response = request && await granted(target, grant, async (token) => {
      await authorizeWrite?.();
      return record(await cloudflare(token, request.path, { method: request.method, json: request.json }));
    });
    return { summary: result(response), url: dashUrl(target.account, zone.name) };
  }, async ({ credentials }, input) => {
    const { target, zone, preview, snapshot } = await resolve(credentials, input);
    return { ...input, account: target.account, snapshot, preview: JSON.stringify({ account: target.account, zone: zone.name, ...preview }) };
  });
}

function accountListAction(
  actionName: string,
  label: string,
  dashSuffix: string,
  fetchItems: (target: CloudflareTarget) => Promise<Record<string, unknown>[]>,
  formatRow: (item: Record<string, unknown>) => string,
  limit = 50,
  allowText = false,
): ConnectorAction {
  const parse = allowText
    ? (s: ConnectorActionStatement) => {
      const value = s.target.trim().toLowerCase();
      return value === "*" ? ({} as Record<string, string>) : CLOUDFLARE_ACCOUNT_ID.test(value) ? { account: value }
        : `name an account: @cloudflare:${actionName}:<account id>|*`;
    }
    : (s: ConnectorActionStatement) => namedAccount(s, `name an account: @cloudflare:${actionName}:<account id>|*`);
  return cfAction("read", parse, async ({ credentials }, input) => {
    const target = await cloudflareTarget(credentials, input.account);
    const items = await fetchItems(target);
    return {
      summary: withLines(`${oneLine(target.name, 80)}: ${items.length} ${label}`, items.slice(0, limit).map(formatRow)),
      url: dashUrl(target.account, dashSuffix),
    };
  });
}

export const CLOUDFLARE_ACTIONS: Record<string, ConnectorAction> = {
  list_accounts: cfAction("read", (s) => s.target.trim() === "*" ? {} : "list them with @cloudflare:list_accounts:*", async ({ credentials }) => {
    const { targets: reached, refused } = await reach(credentials);
    if (!reached.length && refused) throw new ProviderRequestError(403, `Cloudflare refused every connected login: ${refused}`);
    const fallback = credentials.accountId?.trim().toLowerCase();
    const lines = reached.map((t) => `${t.account}  ${oneLine(t.name, 80)}${t.account === fallback ? "  (default)" : ""}`);
    const suffix = refused ? "; a connected login was refused, reconnect it in Apps → Cloudflare" : "";
    return { summary: withLines(`${reached.length} Cloudflare accounts reachable${suffix}`, lines) };
  }),

  query_logs: cfWorkerAction("read", "@cloudflare:query_logs:[<account id>/]<worker> [minutes] [error|warn|log]", "observability/events",
    (statement, target) => {
      const words = statement.text.trim().toLowerCase().split(/\s+/u).filter(Boolean);
      const minutes = words.find((w) => /^[1-9][0-9]{0,5}$/u.test(w)) ?? "60";
      const level = words.find((w) => ["error", "warn", "log", "info"].includes(w)) ?? "error";
      return Number(minutes) > MAX_WINDOW_MINUTES ? `the window is at most ${MAX_WINDOW_MINUTES} minutes` : { ...target, minutes, level };
    }, async (target, input) => {
      const minutes = Number(input.minutes), to = Date.now();
      const result = record(await cloudflare(target.token, `accounts/${target.account}/workers/observability/telemetry/query`, {
        method: "POST",
        json: {
          queryId: "xmatrix-connector", timeframe: { from: to - minutes * 60_000, to },
          view: "calculations", chartType: "aggregate", ignoreSeries: true, limit: LOG_GROUPS,
          parameters: {
            datasets: ["cloudflare-workers"], calculations: [{ operator: "count" }],
            filters: [
              { key: "$metadata.service", operation: "eq", type: "string", value: input.script },
              { key: "$metadata.level", operation: "eq", type: "string", value: input.level },
            ],
            groupBys: [{ type: "string", value: "$metadata.message" }],
          },
        },
      }));
      const calc = record(asArray(result.calculations)[0]);
      const counts = recordList(calc.aggregates).map((a) => ({
        count: Number(a.count) || 0,
        message: oneLine(text(record(asArray(a.groups)[0]).value), 300),
      })).sort((a, b) => b.count - a.count).slice(0, LOG_GROUPS);
      const total = counts.reduce((sum, g) => sum + g.count, 0);
      return {
        summary: withLines(`${input.script}: ${total} ${input.level} events in ${minutes} min (sampled)`, counts.map((g) => `${g.count} × ${g.message}`)),
        data: { counts },
      };
    }),

  list_deployments: cfWorkerAction("read", "@cloudflare:list_deployments:[<account id>/]<worker>", "deployments", undefined, async (target, input) => {
    const listed = (await deployments(target, input.script!)).slice(0, 5);
    const lines = listed.map((d) =>
      `${d.createdOn} · ${d.versions.map((v) => `${v.version_id} ${v.percentage}%`).join(", ")}${d.message ? ` · ${oneLine(d.message, 120)}` : ""}`,
    );
    return { summary: withLines(`${input.script}: ${listed.length} recent deployments`, lines) };
  }),

  rollback: cfWorkerAction("write", "@cloudflare:rollback:[<account id>/]<worker> [version id] [reason]", "deployments", (statement, target) => {
    const [first = "", ...rest] = statement.text.trim().split(/\s+/u), version = UUID_RE.test(first.toLowerCase()) ? first.toLowerCase() : "";
    return { ...target, version, reason: (version ? rest.join(" ") : statement.text).trim().slice(0, 100) };
  }, async (target, input, scriptPath) => {
    const versions = input.version ? [{ version_id: input.version, percentage: 100 }] : (await deployments(target, input.script!))[1]?.versions;
    if (!versions) throw new ProviderRequestError(409, `${input.script} has no earlier deployment to roll back to`);
    await cloudflare(target.token, `${scriptPath}/deployments`, {
      method: "POST",
      json: { strategy: "percentage", versions, annotations: { "workers/message": `xMatrix rollback${input.reason ? `: ${input.reason}` : ""}` } },
    });
    return { summary: `Rolled ${input.script} back to ${versions.map((v) => v.version_id).join(", ")}` };
  }),

  list_databases: accountListAction("list_databases", "D1 databases", "workers/d1",
    (t) => granted(t, D1_GRANT, (tok) => cloudflareList(tok, `accounts/${t.account}/d1/database`, 100)),
    (db) => `${oneLine(text(db.name), 64)}  ${text(db.uuid)}${Number(db.file_size) > 0 ? `  ${(Number(db.file_size) / 1_048_576).toFixed(1)} MiB` : ""}`,
    Infinity, true),

  query_database: cfAccountAction("read", (statement) => {
    const { account, rest } = splitAccount(statement.target.trim());
    if (!DATABASE.test(rest)) return "name a database: @cloudflare:query_database:[<account id>/]<database> <SELECT …>";
    return readOnlySql(statement.text) ?? { database: rest, sql: statement.text.trim(), ...(account ? { account } : {}) };
  }, async (target, input) => {
    const { database, result } = await granted(target, D1_GRANT, async (token) => {
      const found = await databaseId(target, token, input.database!);
      return {
        database: found,
        result: await cloudflare(token, `accounts/${target.account}/d1/database/${found.id}/query`, {
          method: "POST", json: { sql: input.sql }, timeoutMs: D1_QUERY_TIMEOUT_MS,
        }),
      };
    });
    const first = record(asArray(result)[0]), rows = recordList(first.results);
    const columns = [...new Set(rows.flatMap((r) => Object.keys(r)))], shown = rows.slice(0, QUERY_ROWS), read = Number(record(first.meta).rows_read);
    const table = alignedTable([columns.map(cell), ...shown.map((r) => columns.map((c) => cell(r[c])))]);
    return {
      summary: `${database.name}: ${rows.length} ${rows.length === 1 ? "row" : "rows"}`
        + `${rows.length > shown.length ? `, first ${shown.length} shown` : ""}${Number.isFinite(read) ? ` (${read} rows read)` : ""}`
        + (columns.length ? `\n${quoteRetrievedText(table, QUERY_OUTPUT)}` : ""),
      url: dashUrl(target.account, `workers/d1/databases/${database.id}`), data: { rows: shown.map((r) => boundedJsonValue(r)) },
    };
  }),

  list_zones: accountListAction("list_zones", "zones", "",
    (t) => granted(t, ACCESS_GRANT, (tok) => cloudflareList(tok, `zones?account.id=${t.account}`, 100)),
    (z) => `${text(z.name)}  ${text(z.id)}  ${text(z.status)}`),

  create_zone: cfAccountAction("write", (s) => namedDomain(s, "name a zone: @cloudflare:create_zone:[<account id>/]<domain>"), async (target, input) => {
    const existing = (await zonesNamed(target, input.domain!)).find((z) => text(z.name).toLowerCase() === input.domain);
    if (existing) return { summary: `${input.domain} already has zone ${text(existing.id)}`, url: dashUrl(target.account, text(existing.id)) };
    const created = record(await granted(target, ACCESS_GRANT, (token) => cloudflare(token, "zones", {
      method: "POST", json: { name: input.domain, account: { id: target.account }, type: "full" },
    })));
    return { summary: `Created zone ${text(created.name) || input.domain} ${text(created.id)}`, url: dashUrl(target.account, text(created.id)) };
  }),

  update_dns: zoneWrite((s) => parseDns("update", s), (c, i) => dnsChange("update", c, i)),
  upsert_dns: zoneWrite((s) => parseDns("upsert", s), (c, i) => dnsChange("upsert", c, i)),
  delete_dns: zoneWrite((s) => parseDns("delete", s), (c, i) => dnsChange("delete", c, i)),

  read_zone_setting: cfAction("read", (s) => parseSetting(s, false), async ({ credentials }, input) => {
    const { current, zone } = await zoneSetting(credentials, input);
    return {
      summary: `${zone.name} ${input.setting} = ${current.value} (editable=${current.editable})`,
      data: { zone: zone.name, setting: input.setting, value: current.value, editable: current.editable },
    };
  }),

  update_zone_setting: zoneWrite((s) => parseSetting(s, true), settingChange),

  list_dns: cfAction("read", (s) => parseDns("list", s), async ({ credentials }, input) => {
    const { target, zone } = await hostedZone(credentials, input.account, input.domain!);
    const records = await zoneDnsRecords(target, zone.id, input.type ? { type: input.type, name: recordName(zone.name, input.name!) } : undefined);
    const lines = records.slice(0, 50).map((item) =>
      `${text(item.type)}  ${text(item.name)}  ${oneLine(text(item.content), 180)}  id=${text(item.id)} ttl=${text(item.ttl)}`
      + (typeof item.proxied === "boolean" ? ` proxied=${item.proxied}` : "")
      + (typeof item.priority === "number" ? ` priority=${item.priority}` : ""),
    );
    return { summary: withLines(`${zone.name}: ${records.length} DNS records`, lines), url: dashUrl(target.account, `${zone.id}/dns/records`) };
  }),

  put_dns: cfAction("write", (statement) => {
    const usage = "name a record: @cloudflare:put_dns:[<account id>/]<zone> <TYPE> <name> <content> [proxied]";
    const { account, rest } = splitAccount(statement.target.trim().toLowerCase());
    const parts = statement.text.trim().match(/^([A-Za-z]+)\s+(\S+)\s+(\S[\s\S]*)$/u);
    if (!DOMAIN.test(rest) || !parts) return usage;
    const type = parts[1]!.toUpperCase(), name = parts[2]!.toLowerCase();
    const proxiedWord = PROXIABLE.has(type) ? parts[3]!.trim().match(/^(\S+)\s+proxied$/iu) : null;
    const content = proxiedWord ? proxiedWord[1]! : parts[3]!.trim();
    if (!DNS_TYPE.test(type) || !DNS_LABEL.test(name) || content.length > DNS_CONTENT || /[\r\n]/u.test(content)) return usage;
    if (PROXIABLE.has(type) && /\s/u.test(content)) return usage;
    return { domain: rest, type, name, content, ...(proxiedWord ? { proxied: "1" } : {}), ...(account ? { account } : {}) };
  }, async ({ credentials }, input) => {
    const { target, zone } = await hostedZone(credentials, input.account, input.domain!);
    const fqdn = recordName(zone.name, input.name!), written = dnsContent(input.type!, input.content!);
    const url = dashUrl(target.account, `${zone.id}/dns/records`);
    const listed = await zoneDnsRecords(target, zone.id, { type: input.type!, name: fqdn });
    if (listed.some((i) => text(i.content) === written.content && (written.priority === undefined || Number(i.priority) === written.priority))) {
      return { summary: `${input.type} ${fqdn} already has that content`, url };
    }
    await granted(target, ACCESS_GRANT, (token) => cloudflare(token, `zones/${zone.id}/dns_records`, {
      method: "POST",
      json: {
        type: input.type, name: fqdn, content: written.content, ttl: 1,
        ...(written.priority === undefined ? {} : { priority: written.priority }),
        ...(PROXIABLE.has(input.type!) ? { proxied: input.proxied === "1" } : {}),
      },
    }));
    return { summary: `Added ${input.type} ${fqdn}${input.proxied === "1" ? " (proxied)" : ""}`, url };
  }),

  list_domains: accountListAction("list_domains", "registered domains", "domains/registrations", registrarDomains,
    (d) => `${text(d.domain_name) || text(d.name)}  ${text(d.status)}${text(d.expires_at) ? `  expires ${text(d.expires_at)}` : ""}`
      + `${d.auto_renew === true ? "  auto-renew" : d.auto_renew === false ? "  no auto-renew" : ""}`),

  check_domain: cfAccountAction("read", (s) => namedDomain(s, "name a domain: @cloudflare:check_domain:[<account id>/]<domain>"), async (target, input) => ({
    summary: domainCheckSummary(input.domain!, await domainCheck(target, input.domain!)), url: dashUrl(target.account, "domains/registrations"),
  })),

  register_domain: cfAccountAction("write", (s) => namedDomain(s, "name a domain: @cloudflare:register_domain:[<account id>/]<domain>"),
    async (target, input) => {
    const row = await domainCheck(target, input.domain!);
    if (row.registrable !== true) throw new ProviderRequestError(409, `${input.domain} is not registrable${text(row.reason) ? `: ${text(row.reason)}` : ""}`);
    if (text(row.tier) === "premium") throw new ProviderRequestError(409, `${input.domain} is premium; this command registers standard domains only`);
    const created = record(await granted(target, ACCESS_GRANT, (token) => cloudflare(token, `accounts/${target.account}/registrar/registrations`, {
      method: "POST", json: { domain_name: input.domain, auto_renew: true }, timeoutMs: 25_000,
    })));
    const state = text(created.state) || "submitted";
    if (state === "failed" || state === "action_required" || state === "blocked") {
      const msg = text(record(created.error).message);
      throw new ProviderRequestError(502, `${input.domain}: registration ${state}${msg ? `: ${msg}` : ""}`);
    }
    return { summary: domainCheckSummary(input.domain!, row, state), url: dashUrl(target.account, "domains/registrations") };
  }),

  list_workers: accountListAction("list_workers", "Workers", "workers/overview",
    (t) => granted(t, ACCESS_GRANT, (tok) => cloudflareList(tok, `accounts/${t.account}/workers/scripts`, 100)), (s) => text(s.id)),

  list_worker_secrets: cfWorkerAction("read", "@cloudflare:list_worker_secrets:[<account id>/]<worker>", "settings", undefined,
    async (target, input, scriptPath) => {
      const listed = await granted(target, WORKERS_GRANT, (token) => cloudflare(token, `${scriptPath}/secrets`));
      const rows = recordList(listed)
        .map((i) => ({ name: text(i.name), type: text(i.type) || "secret_text" })).filter((i) => SECRET_NAME.test(i.name));
      return {
        summary: withLines(`${input.script}: ${rows.length} secret${rows.length === 1 ? "" : "s"}`, rows.slice(0, 100).map((i) => `${i.name}  ${i.type}`)),
      };
    }),

  put_worker_secret: cfWorkerAction("write", "@cloudflare:put_worker_secret:[<account id>/]<worker> <NAME> <value>", "settings",
    (statement, target) => {
      const usage = "name a Worker, secret name, and value: @cloudflare:put_worker_secret:[<account id>/]<worker> <NAME> <value>";
      const parts = statement.text.trim().match(/^(\S+)\s+([\s\S]+)$/u), value = parts?.[2]?.trim() ?? "";
      if (!parts || !SECRET_NAME.test(parts[1]!) || !value || /[\r\n\p{Cc}]/u.test(value) || utf8ByteLength(value) > MAX_SECRET_BYTES) return usage;
      return { ...target, name: parts[1]!, value };
    }, async (target, input, scriptPath) => {
      await granted(target, WORKERS_GRANT, (token) =>
        cloudflare(token, `${scriptPath}/secrets`, { method: "PUT", json: { name: input.name, text: input.value, type: "secret_text" } }));
      return { summary: `Set secret ${input.name} on Worker ${input.script} (${input.value!.length} chars).` };
    }),

  attach_domain: cfAction("write", (statement) => {
    const usage = "name a hostname and Worker: @cloudflare:attach_domain:[<account id>/]<hostname> <worker>";
    const { account, rest } = splitAccount(statement.target.trim().toLowerCase()), worker = statement.text.trim().toLowerCase();
    return DOMAIN.test(rest) && SCRIPT.test(worker) ? { domain: rest, worker, ...(account ? { account } : {}) } : usage;
  }, async ({ credentials }, input) => {
    const { target, zone } = await hostedZone(credentials, input.account, input.domain!);
    const attached = record(await granted(target, ACCESS_GRANT, (token) => cloudflare(token, `accounts/${target.account}/workers/domains`, {
      method: "PUT", json: { hostname: input.domain, service: input.worker, environment: "production", enabled: true, zone_id: zone.id, zone_name: zone.name },
    })));
    return { summary: `Attached ${text(attached.hostname) || input.domain} to ${text(attached.service) || input.worker}`,
      url: workerDash(target.account, input.worker!, "domains") };
  }),

  send_email: cfAction("write", (statement) => {
    const usage = "name recipient, sender, subject and body: @cloudflare:send_email:[<account id>/]<to address> "
      + "from:<sender address> [reply_to:<address>] <subject>\\n<body>";
    const { account, rest } = splitAccount(statement.target.trim()), to = emailAddress(rest), opts: Record<string, string> = {};
    let remainder = to && to === rest ? (requireText(statement) ?? "") : "";
    if (!remainder) return usage;
    for (let m; (m = remainder.match(/^(from|reply_to):(\S+)(?:\s+|$)/iu)); remainder = remainder.slice(m[0].length)) {
      const key = m[1]!.toLowerCase(), parsed = emailAddress(m[2]!);
      if (!parsed || opts[key]) return usage;
      opts[key] = parsed;
    }
    const { title: subject, body } = titleAndBody(remainder);
    if (!opts.from || !subject || !body || /[\r\n\p{Cc}]/u.test(subject)) return usage;
    return { ...(account ? { account } : {}), to: to!, from: opts.from, ...(opts.reply_to ? { replyTo: opts.reply_to } : {}), subject, body };
  }, async ({ credentials, authorizeWrite }, input) => {
    const target = await cloudflareTarget(credentials, input.account);
    await authorizeWrite?.();
    const sent = record(await granted(target, EMAIL_SENDING_GRANT, (token) =>
      cloudflare(token, `accounts/${target.account}/email/sending/send`, {
        method: "POST",
        json: { from: input.from, to: input.to, ...(input.replyTo ? { reply_to: input.replyTo } : {}), subject: input.subject, text: input.body },
      })));
    const delivered = stringList(sent.delivered), queued = stringList(sent.queued);
    const bounced = stringList(sent.permanent_bounces), suppressed = stringList(sent.suppressed_recipients);
    if (!delivered.length && !queued.length && (bounced.length || suppressed.length)) {
      const reasons = [
        bounced.length ? `permanently bounced (${bounced.join(", ")})` : "",
        suppressed.length ? `suppressed (${suppressed.join(", ")})` : "",
      ].filter(Boolean);
      throw new ProviderRequestError(502, `Cloudflare did not accept email to ${input.to}: ${reasons.join("; ")}`);
    }
    const status = delivered.length ? "delivered" : queued.length ? "queued" : "accepted", messageId = text(sent.message_id);
    return {
      summary: `Sent email via Cloudflare (${status}${messageId ? `, message ${messageId}` : ""}) from ${input.from} to ${input.to}.`,
      url: dashUrl(target.account, "email/sending"),
    };
  }, async ({ credentials }, input) => {
    const target = await cloudflareTarget(credentials, input.account);
    return { ...input, account: target.account, accountName: oneLine(target.name, 80) };
  }),
};
