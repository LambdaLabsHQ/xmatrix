import { sha256Hex, utf8ByteLength } from "@xmatrix/protocol";
import { ConnectorRemedy, providerJson, providerUrl, ProviderRequestError } from "./http";
import { oneLine, parseJsonObject, record, text } from "./event-format";
import type { ConnectorAction, ConnectorActionStatement, ConnectorSubscriptionSync } from "./provider";
import { connectorIngressUrl } from "./credentials";
import { quoteRetrievedText, requireText, titleAndBody } from "./actions/common";
import { CLOUDFLARE_ACCOUNT_ID, cloudflareSource } from "./cloudflare-events";
import { addCloudflareLogin, parseCloudflareLogins, type CloudflareAccountRef } from "./cloudflare-logins";

/*
 * Cloudflare account API for the connector (docs/operations/app-connectors.md).
 * A connection holds several OAuth logins (cloudflare-logins.ts), and each
 * login may reach several accounts. Every command and subscription may name
 * the account by its id (`<account id>/…`); without one it uses the
 * connection's default account (Account ID), or the only account its logins
 * reach. Which login serves an account is read live from Cloudflare.
 *
 * The Space's subscriptions are the authority for which notifications reach
 * xMatrix: subscribing to an alert type makes the account have one webhook
 * destination pointing at this connection's ingress and one policy named
 * `xMatrix · <alert type> · <Space id>` sending to it, and the Space's last
 * unsubscribe removes the policy. Names carry the Space, so two Spaces that
 * connect one account never touch each other's configuration. Agents read and
 * write the account's zones, DNS and registrar domains, list Workers and attach
 * a hostname to one, read Workers logs, deployments and D1, and may roll a
 * Worker back where the Channel allows it. D1 stays read-only.
 */

const SCRIPT = /^[a-z0-9][a-z0-9_-]{0,62}$/u;
const SECRET_NAME = /^[A-Za-z_][A-Za-z0-9_]{0,127}$/u;
const MAX_SECRET_BYTES = 4_096;
const MAX_EMAIL_ADDRESS = 254;
const EMAIL_ADDRESS = /^[^\s@<>(),;:"\\[\]]+@[^\s@<>(),;:"\\[\]]+\.[^\s@<>(),;:"\\[\]]+$/u;
const DOMAIN = /^(?:[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?\.)+[a-z]{2,24}$/u;
const DNS_TYPE = /^(?:A|AAAA|CNAME|TXT|MX|NS|CAA)$/u;
const DNS_LABEL = /^(?:@|\*|[a-z0-9_](?:[a-z0-9_-]{0,61}[a-z0-9_])?(?:\.[a-z0-9_](?:[a-z0-9_-]{0,61}[a-z0-9_])?)*)$/u;
const DNS_CONTENT = 2_048;
const PROXIABLE = new Set(["A", "AAAA", "CNAME"]);
const DATABASE = /^[A-Za-z0-9][A-Za-z0-9_-]{0,63}$/u;
const DATABASE_ID = /^[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12}$/u;
const VERSION = /^[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12}$/u;
const destinationName = (spaceId: string) => `xMatrix · ${spaceId}`;
const policyName = (alertType: string, spaceId: string) => `xMatrix · ${alertType} · ${spaceId}`;
const MAX_WINDOW_MINUTES = 7 * 24 * 60;
const LOG_GROUPS = 10;
const MAX_SQL = 4_000;
const QUERY_ROWS = 50;
const QUERY_CELL = 120;
const QUERY_OUTPUT = 6_000;

type Credentials = Readonly<Record<string, string>>;
/**
 * One way into Cloudflare: a stored OAuth login, or a pasted API token.
 * `label` names it the way Apps → Cloudflare lists it, for error messages.
 */
interface Login { token: string; label: string }
/** An account and the login that reaches it. */
/**
 * An account and the logins that reach it: `token` is the first, `tokens`
 * every one in connection order, for calls whose scope an older grant lacks.
 */
export interface CloudflareTarget { account: string; name: string; token: string; tokens: string[]; labels: string[] }

function logins(credentials: Credentials): Login[] {
  const list: Login[] = parseCloudflareLogins(credentials.logins).map((login) => ({ token: login.accessToken,
    label: `connected ${login.connectedAt.slice(0, 10)}` }));
  /* A connection that has not been connected again since logins existed keeps its single grant. */
  if (credentials.oauthToken) list.push({ token: credentials.oauthToken, label: "connected before logins were listed" });
  if (credentials.apiToken) list.push({ token: credentials.apiToken, label: "the pasted API token" });
  if (!list.length) throw new ConnectorRemedy(401, "Connect Cloudflare first", { kind: "reconnect" });
  return list;
}

async function cloudflarePayload(token: string, path: string, init: RequestInit & { json?: unknown; timeoutMs?: number } = {}):
  Promise<Record<string, unknown>> {
  const payload = await providerJson(providerUrl("https://api.cloudflare.com/client/v4/", path),
    { ...init, headers: { authorization: `Bearer ${token}` } });
  if (payload.success !== true) {
    const reasons = (Array.isArray(payload.errors) ? payload.errors : []).map((error) => text(record(error).message)).filter(Boolean);
    const denied = Array.isArray(payload.errors) && payload.errors.some(error => [10000, 9109].includes(Number(record(error).code)));
    throw new ProviderRequestError(denied ? 403 : 502, `Cloudflare refused the request${reasons.length ? `: ${reasons.join("; ").slice(0, 300)}` : ""}`, "provider_status");
  }
  return payload;
}

async function cloudflare(token: string, path: string, init: RequestInit & { json?: unknown; timeoutMs?: number } = {}): Promise<unknown> {
  return (await cloudflarePayload(token, path, init)).result;
}

/*
 * Every page of a Cloudflare list. The page bound only stops a provider that
 * never reports its last page; real lists end long before it.
 */
const MAX_PAGES = 100;
/* D1 lets one query run for up to 30 seconds; the API call waits that long and a little more for its answer. */
const D1_QUERY_TIMEOUT_MS = 35_000;
async function cloudflareList(token: string, path: string, perPage: number): Promise<Record<string, unknown>[]> {
  const items: Record<string, unknown>[] = [];
  for (let page = 1; page <= MAX_PAGES; page++) {
    const payload = await cloudflarePayload(token, `${path}${path.includes("?") ? "&" : "?"}page=${page}&per_page=${perPage}`);
    if (!Array.isArray(payload.result)) throw new ProviderRequestError(502, "Cloudflare did not return a list");
    const result = payload.result.map(record);
    items.push(...result);
    const pages = Number(record(payload.result_info).total_pages);
    if (Number.isFinite(pages) ? page >= pages : result.length < perPage) return items;
  }
  throw new ProviderRequestError(502, "Cloudflare did not finish listing");
}

/** The accounts one token reaches, with their names. */
export async function cloudflareAccounts(token: string): Promise<CloudflareAccountRef[]> {
  return (await cloudflareList(token, "accounts", 50))
    .map((account) => ({ id: text(account.id).toLowerCase(), name: text(account.name) }))
    .filter((account) => CLOUDFLARE_ACCOUNT_ID.test(account.id));
}

/**
 * Every account the connection reaches, each served by the first login that
 * reaches it. A refused login (revoked, or its grant could not be renewed)
 * does not hide the accounts the other logins reach; its reason is kept for
 * when nothing else reaches the wanted account.
 */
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

/**
 * The account a command or subscription acts on: the one it names, else the
 * connection's default account, else the only account its logins reach.
 */
export async function cloudflareTarget(credentials: Credentials, named?: string): Promise<CloudflareTarget> {
  const { targets: reached, refused } = await reach(credentials);
  const wanted = (named || credentials.accountId?.trim() || "").toLowerCase();
  const hint = refused ? `; a connected login was refused (${refused}), reconnect it in Apps → Cloudflare` : "";
  if (wanted) {
    const target = reached.find((candidate) => candidate.account === wanted);
    if (!target) {
      throw new ProviderRequestError(403, (named ? `No connected Cloudflare login reaches account ${wanted}`
        : "This Cloudflare login cannot reach the configured Account ID") + hint);
    }
    return target;
  }
  if (reached.length === 0 && refused) throw new ProviderRequestError(403, `Cloudflare refused every connected login: ${refused}`);
  if (reached.length !== 1) {
    throw new ProviderRequestError(400, `This Cloudflare connection reaches ${reached.length} accounts; set Account ID on the connection, ` +
      "or name one as <account id>/… (list them with @cloudflare:list_accounts:*)");
  }
  return reached[0]!;
}

/** Check: every login reaches an account, and the default account is reachable. */
export async function verifyCloudflare(credentials: Credentials): Promise<void> {
  for (const login of logins(credentials)) {
    if ((await cloudflareAccounts(login.token)).length === 0) throw new ProviderRequestError(403, "This Cloudflare login reaches no account");
  }
  if (credentials.accountId?.trim()) await cloudflareTarget(credentials);
}

/** OAuth grant context: the account, when the login reaches only one. */
export async function cloudflareGrantContext(accessToken: string): Promise<Record<string, string>> {
  const visible = await cloudflareAccounts(accessToken);
  return visible.length === 1 ? { accountId: visible[0]!.id } : {};
}

/**
 * The credential values one OAuth Connect writes: its grant added to the
 * connection's logins (cloudflare-logins.ts), with the accounts it reaches.
 */
export async function connectCloudflareLogin(stored: Credentials, grant: Readonly<Record<string, string | null>>,
  actorUserId: string): Promise<Record<string, string | null>> {
  const accessToken = grant.oauthToken ?? "";
  if (!accessToken) throw new ProviderRequestError(400, "Cloudflare did not issue a token; restart Connect");
  const legacyAccounts = stored.oauthToken ? await cloudflareAccounts(stored.oauthToken).catch(() => []) : [];
  return addCloudflareLogin(stored, { accessToken, refreshToken: grant.oauthRefreshToken ?? "",
    expiresAt: Number(grant.oauthExpiresAt) || Date.now(), accounts: await cloudflareAccounts(accessToken),
    legacyAccounts, actorUserId });
}

/** `<account id>/<rest>` or `<rest>`: the named account, if any, and the rest. */
function splitAccount(value: string): { account?: string; rest: string } {
  const slash = value.indexOf("/");
  if (slash < 0) return { rest: value };
  const account = value.slice(0, slash).toLowerCase();
  return CLOUDFLARE_ACCOUNT_ID.test(account) ? { account, rest: value.slice(slash + 1) } : { rest: value };
}

async function alertTypes(target: CloudflareTarget): Promise<Set<string>> {
  const groups = record(await cloudflare(target.token, `accounts/${target.account}/alerting/v3/available_alerts`));
  return new Set(Object.values(groups).flatMap((list) => Array.isArray(list) ? list : [])
    .map((alert) => text(record(alert).type)).filter(Boolean));
}

/*
 * The account's webhook destination for this connection's ingress URL. It is
 * created once and given the current secret on every subscribe, so a
 * regenerated secret heals instead of failing every delivery.
 */
async function destination(target: CloudflareTarget, secret: string | undefined, url: string, spaceId: string): Promise<string> {
  if (!secret) throw new ProviderRequestError(409, "The connection has no webhook secret; reconnect Cloudflare");
  const hooks = `accounts/${target.account}/alerting/v3/destinations/webhooks`;
  const body = { name: destinationName(spaceId), url, secret };
  const listed = await cloudflare(target.token, hooks);
  const existing = text((Array.isArray(listed) ? listed : []).map(record).find((hook) => text(hook.url) === url)?.id);
  if (existing) {
    await cloudflare(target.token, `${hooks}/${encodeURIComponent(existing)}`, { method: "PUT", json: body });
    return existing;
  }
  const created = record(await cloudflare(target.token, hooks, { method: "POST", json: body }));
  if (!text(created.id)) throw new ProviderRequestError(502, "Cloudflare did not return the webhook destination");
  return text(created.id);
}

async function policies(target: CloudflareTarget, alertType: string, spaceId: string) {
  const listed = await cloudflare(target.token, `accounts/${target.account}/alerting/v3/policies`);
  return (Array.isArray(listed) ? listed : []).map(record)
    .filter((policy) => text(policy.alert_type) === alertType && text(policy.name) === policyName(alertType, spaceId));
}

async function removePolicies(target: CloudflareTarget, listed: Record<string, unknown>[]) {
  for (const policy of listed) {
    await cloudflare(target.token, `accounts/${target.account}/alerting/v3/policies/${encodeURIComponent(text(policy.id))}`,
      { method: "DELETE" });
  }
}

export const CLOUDFLARE_SUBSCRIPTIONS: ConnectorSubscriptionSync = {
  async sync({ env, spaceId, credentials, source, subscribed }) {
    /* `*` routes whatever the accounts already send here; it configures nothing. */
    if (source === "*") return undefined;
    const origin = env.HUB_URL?.trim();
    if (!origin || !credentials.ingressKey) throw new ProviderRequestError(503, "Cloudflare ingress is not configured");
    const { account: named, rest: alertType } = splitAccount(source);
    const target = await cloudflareTarget(credentials, named);
    /* Deliveries are routed by cloudflareSource; a source it never produces would never fire. */
    if (cloudflareSource(credentials, target.account, alertType) !== source) {
      return named ? `${named} is this connection's default account; subscribe to ${alertType}`
        : `this connection has no default account; subscribe to ${target.account}/${alertType} or set Account ID`;
    }
    const current = await policies(target, alertType, spaceId);
    if (!subscribed) {
      await removePolicies(target, current);
      return undefined;
    }
    const known = await alertTypes(target);
    if (!known.has(alertType)) {
      const examples = [...known].filter((type) => /workers|incident|health|billing|ssl/u.test(type)).slice(0, 6);
      return `${alertType} is not a Cloudflare alert type for this account${examples.length ? ` (e.g. ${examples.join(", ")})` : ""}`;
    }
    const hook = await destination(target, credentials.webhookSecret,
      connectorIngressUrl(origin, "cloudflare", spaceId, credentials.ingressKey), spaceId);
    const routesHere = (policy: Record<string, unknown>) => {
      const targets = record(policy.mechanisms).webhooks;
      return Array.isArray(targets) && targets.some((item) => text(record(item).id) === hook);
    };
    if (current.some(routesHere)) return undefined;
    /* A policy of ours that sends to a retired ingress URL is replaced, never duplicated. */
    await removePolicies(target, current);
    await cloudflare(target.token, `accounts/${target.account}/alerting/v3/policies`, { method: "POST", json: {
      name: policyName(alertType, spaceId), alert_type: alertType, enabled: true,
      description: "Managed by xMatrix: unsubscribe in xMatrix to remove.",
      mechanisms: { webhooks: [{ id: hook }] }, filters: {} } });
    return undefined;
  },
};

/** `[<account id>/]<worker>`, or the reason it is not one. */
function workerTarget(statement: { target: string }, usage: string): Record<string, string> | string {
  const { account, rest } = splitAccount(statement.target.trim());
  const name = rest.toLowerCase();
  return SCRIPT.test(name) ? { script: name, ...(account ? { account } : {}) } : `name a Worker: ${usage}`;
}

const dashboard = (account: string, script: string, page: string) =>
  `https://dash.cloudflare.com/${account}/workers/services/view/${script}/production/${page}`;

/* `@cloudflare:query_logs:[<account id>/]<worker> [minutes] [error|warn|log]`: grouped log messages, newest window. */
async function queryLogs(credentials: Credentials, input: Record<string, string>) {
  const target = await cloudflareTarget(credentials, input.account);
  const minutes = Number(input.minutes);
  const to = Date.now();
  const result = record(await cloudflare(target.token, `accounts/${target.account}/workers/observability/telemetry/query`, {
    method: "POST", json: {
      queryId: "xmatrix-connector", timeframe: { from: to - minutes * 60_000, to },
      view: "calculations", chartType: "aggregate", ignoreSeries: true, limit: LOG_GROUPS,
      parameters: { datasets: ["cloudflare-workers"], calculations: [{ operator: "count" }],
        filters: [
          { key: "$metadata.service", operation: "eq", type: "string", value: input.script },
          { key: "$metadata.level", operation: "eq", type: "string", value: input.level },
        ],
        groupBys: [{ type: "string", value: "$metadata.message" }] } } }));
  const calculation = record(Array.isArray(result.calculations) ? result.calculations[0] : undefined);
  const groups = (Array.isArray(calculation.aggregates) ? calculation.aggregates : []).map(record)
    .map((aggregate) => ({ count: Number(aggregate.count) || 0,
      message: text(record(Array.isArray(aggregate.groups) ? aggregate.groups[0] : undefined).value) }))
    .sort((left, right) => right.count - left.count).slice(0, LOG_GROUPS);
  const lines = groups.map((group) => `${group.count} × ${oneLine(group.message, 300)}`);
  const counts = groups.map((group) => ({ count: group.count, message: oneLine(group.message, 300) }));
  return {
    summary: `${input.script}: ${groups.reduce((sum, group) => sum + group.count, 0)} ${input.level} events in ${minutes} min (sampled)` +
      (lines.length ? `\n${quoteRetrievedText(lines.join("\n"))}` : ""),
    url: dashboard(target.account, input.script!, "observability/events"),
    data: { counts },
  };
}

async function deployments(target: CloudflareTarget, name: string) {
  const result = record(await cloudflare(target.token, `accounts/${target.account}/workers/scripts/${name}/deployments`));
  return (Array.isArray(result.deployments) ? result.deployments : []).map(record)
    .map((deployment) => ({ id: text(deployment.id), createdOn: text(deployment.created_on),
      message: text(record(deployment.annotations)["workers/message"]),
      versions: (Array.isArray(deployment.versions) ? deployment.versions : []).map(record)
        .map((version) => ({ version_id: text(version.version_id), percentage: Number(version.percentage) }))
        .filter((version) => VERSION.test(version.version_id) && version.percentage > 0 && version.percentage <= 100) }))
    .filter((deployment) => deployment.versions.length > 0)
    .sort((left, right) => right.createdOn.localeCompare(left.createdOn));
}

/*
 * D1 reads run one SELECT. Cloudflare's d1.read grant is the authority that
 * keeps them read-only; this check refuses anything else before the call so a
 * login that also holds write access cannot be used to change data.
 */
const WRITES = /\b(?:INSERT|UPDATE|DELETE|REPLACE\s+INTO|UPSERT|CREATE|DROP|ALTER|ATTACH|DETACH|PRAGMA|VACUUM|REINDEX|ANALYZE|BEGIN|COMMIT|ROLLBACK|SAVEPOINT|RELEASE|TRUNCATE)\b/iu;

/** SQL outside quoted tokens and comments, in lexical order. A quote in a comment
 * never opens a string, and a comment marker in a string never opens a comment. */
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
        if (close !== "]" && sql[at] === close) { at++; continue; }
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
  if (DATABASE_ID.test(database)) return { id: database, name: database };
  const listed = await cloudflare(token, `accounts/${target.account}/d1/database?name=${encodeURIComponent(database)}&per_page=10`);
  const found = (Array.isArray(listed) ? listed : []).map(record).find((item) => text(item.name) === database);
  if (!found || !DATABASE_ID.test(text(found.uuid))) {
    throw new ProviderRequestError(404, `Account ${target.account} has no D1 database named ${database}`);
  }
  return { id: text(found.uuid), name: database };
}

/* A grant from before a scope was offered answers with an authorization error. */
function isGrantRefusal(error: unknown): error is ProviderRequestError {
  return error instanceof ProviderRequestError && (error.failureKind === "http_status" || error.failureKind === "provider_status")
    && (error.status === 401 || error.status === 403);
}

const D1_GRANT = "D1 read access";
const ACCESS_GRANT = "zone, DNS and registrar access";
const WORKERS_GRANT = "Workers script edit access";
const EMAIL_SENDING_GRANT = "Email Sending write access";

function emailAddress(raw: string): string | undefined {
  const value = raw.trim();
  return value.length <= MAX_EMAIL_ADDRESS && EMAIL_ADDRESS.test(value) ? value : undefined;
}

function stringList(value: unknown): string[] {
  return Array.isArray(value) ? value.map((item) => text(item)).filter(Boolean) : [];
}

/*
 * One call that needs a scope a login may lack. Each login that reaches the
 * account is tried in turn, so a login granted before the scope existed does
 * not hide another login that holds it; a refused call changed nothing, so a
 * write may be retried. When every login refuses, the error says how many
 * reach the account, so the person knows which login to connect again.
 */
async function granted<T>(target: CloudflareTarget, grant: string, call: (token: string) => Promise<T>): Promise<T> {
  let refusal: ProviderRequestError | undefined;
  for (const token of target.tokens) {
    try {
      return await call(token);
    } catch (error) {
      if (!isGrantRefusal(error)) throw error;
      refusal ??= error;
    }
  }
  const named = target.labels.join("; ");
  const reaching = target.tokens.length === 1 ? `the 1 connected login that reaches it (${named}) lacks it`
    : `none of the ${target.tokens.length} connected logins that reach it (${named}) holds it`;
  /*
   * Connecting again replaces a login only when the new grant reaches the same
   * accounts, so the person must sign in as that account's Cloudflare user and
   * select the account with full access on the consent page.
   */
  throw new ProviderRequestError(403, `${refusal?.message ?? "Cloudflare refused the request"}. ` +
    `Reconnect Cloudflare in Apps to grant ${grant} on ${oneLine(target.name, 80) || target.account} (${reaching}): ` +
    "sign in as a Cloudflare user of that account, select it on the consent page with full access, " +
    "and check the account allows public OAuth apps (Manage Account → Members → Settings)" +
    (grant === ZONE_GRANT ? ". Zone Settings scopes must be enabled for this OAuth client and Hub, or use a scoped API token" : ""));
}

function namedAccount(statement: { target: string; text: string }, usage: string): Record<string, string> | string {
  if (statement.text.trim()) return usage;
  const value = statement.target.trim().toLowerCase();
  if (value === "*") return {};
  return CLOUDFLARE_ACCOUNT_ID.test(value) ? { account: value } : usage;
}

function namedDomain(statement: { target: string; text: string }, usage: string): Record<string, string> | string {
  if (statement.text.trim()) return usage;
  const { account, rest } = splitAccount(statement.target.trim().toLowerCase());
  return DOMAIN.test(rest) ? { domain: rest, ...(account ? { account } : {}) } : usage;
}

async function zonesNamed(target: CloudflareTarget, name: string): Promise<Record<string, unknown>[]> {
  return granted(target, ACCESS_GRANT, (token) => cloudflareList(token, `zones?account.id=${target.account}&name=${encodeURIComponent(name)}`, 20));
}

/* The zone is the hostname or the longest suffix of it that this account holds. */
async function zoneForHost(target: CloudflareTarget, hostname: string): Promise<{ id: string; name: string }> {
  const labels = hostname.split(".");
  for (let start = 0; start <= labels.length - 2; start++) {
    const name = labels.slice(start).join(".");
    const found = (await zonesNamed(target, name)).find((zone) => text(zone.name).toLowerCase() === name);
    const id = text(found?.id);
    if (found && CLOUDFLARE_ACCOUNT_ID.test(id)) return { id, name };
  }
  throw new ProviderRequestError(404, `No Cloudflare zone contains ${hostname}`);
}

async function hostedZone(credentials: Credentials, account: string | undefined, hostname: string):
  Promise<{ target: CloudflareTarget; zone: { id: string; name: string } }> {
  const target = await cloudflareTarget(credentials, account);
  return { target, zone: await zoneForHost(target, hostname) };
}

function recordName(zone: string, name: string): string {
  if (name === "@" || name === zone) return zone;
  return name.endsWith(`.${zone}`) ? name : `${name}.${zone}`;
}

/* Registrar lists use a cursor, not the page numbers the rest of the API uses. */
async function registrarDomains(target: CloudflareTarget): Promise<Record<string, unknown>[]> {
  const items: Record<string, unknown>[] = [];
  let cursor = "";
  for (let page = 0; page < 20; page++) {
    const query = cursor ? `?per_page=50&cursor=${encodeURIComponent(cursor)}` : "?per_page=50";
    const payload = await granted(target, ACCESS_GRANT, (token) => cloudflarePayload(token, `accounts/${target.account}/registrar/registrations${query}`));
    const result = Array.isArray(payload.result) ? payload.result.map(record) : [];
    items.push(...result);
    const info = record(payload.result_info);
    const next = text(info.cursor) || text(record(info.cursors).after);
    if (!next || next === cursor) return items;
    cursor = next;
  }
  return items;
}

async function domainCheck(target: CloudflareTarget, domain: string): Promise<Record<string, unknown>> {
  const checked = record(await granted(target, ACCESS_GRANT, (token) => cloudflare(token, `accounts/${target.account}/registrar/domain-check`,
    { method: "POST", json: { domains: [domain] }, timeoutMs: 20_000 })));
  return record((Array.isArray(checked.domains) ? checked.domains : [])[0]);
}

function domainPrice(row: Record<string, unknown>): { cost: string; renewal: string; currency: string } {
  const pricing = record(row.pricing);
  return { cost: text(pricing.registration_cost), renewal: text(pricing.renewal_cost), currency: text(pricing.currency) || "USD" };
}

/* MX content is `<priority> <host>`; every other type is stored as written. */
function dnsContent(type: string, raw: string): { content: string; priority?: number } {
  if (type !== "MX") return { content: raw };
  const match = raw.match(/^(\d{1,5})\s+(\S+)$/u);
  if (!match) throw new ProviderRequestError(400, "an MX record is <priority> <host>");
  return { content: match[2]!, priority: Number(match[1]) };
}

const QUERY_JSON_STRING = 2_000;
function boundedJsonValue(value: unknown, depth = 0): unknown {
  if (value === null || value === undefined) return null;
  if (typeof value === "boolean") return value;
  if (typeof value === "number") return Number.isFinite(value) ? value : null;
  if (typeof value === "string") return value.length > QUERY_JSON_STRING ? `${value.slice(0, QUERY_JSON_STRING)}…` : value;
  if (Array.isArray(value)) return depth >= 4 ? "[…]" : value.slice(0, QUERY_ROWS).map((item) => boundedJsonValue(item, depth + 1));
  if (typeof value === "object") {
    if (depth >= 4) return "{…}";
    return Object.fromEntries(Object.entries(value as Record<string, unknown>).slice(0, QUERY_ROWS)
      .map(([key, item]) => [key, boundedJsonValue(item, depth + 1)]));
  }
  return String(value);
}

function cell(value: unknown): string {
  if (value === null || value === undefined) return "NULL";
  return oneLine(typeof value === "object" ? JSON.stringify(value) : String(value), QUERY_CELL).replace(/\t/gu, " ");
}

/* Columns padded with spaces line up in any monospaced reading; tabs only did while every value was short. */
function alignedTable(lines: string[][]): string {
  const widths = lines[0]!.map((_, index) => Math.max(...lines.map((line) => line[index]!.length)));
  return lines.map((line) => line.map((value, index) => index === line.length - 1 ? value : value.padEnd(widths[index]!))
    .join("  ").trimEnd()).join("\n");
}

type ZoneInput = Record<string, string>;
type DnsOperation = "list" | "update" | "upsert" | "delete";
const ZONE_GRANT = "Zone Settings Read and Write access";
const ZONE_CREDENTIALS = ["logins|oauthToken|apiToken"];

/* A misspelled subdomain must never silently select the parent zone for a write. */
async function exactZone(credentials: Credentials, input: ZoneInput) {
  const target = await cloudflareTarget(credentials, input.account);
  const matches = (await zonesNamed(target, input.domain!)).filter(item => text(item.name).toLowerCase() === input.domain);
  const zone = matches[0];
  const id = text(zone?.id);
  if (matches.length !== 1 || !CLOUDFLARE_ACCOUNT_ID.test(id) ||
      (zone?.account !== undefined && record(zone.account).id !== target.account)) {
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
  const type = match?.[1]?.toUpperCase() ?? "";
  const name = match?.[2]?.toLowerCase() ?? "";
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
  if (!patch || !Object.keys(patch).length || Object.keys(patch).some(key => !["content", "ttl", "priority", "proxied"].includes(key))) {
    return "supply a JSON object with content, ttl, proxied or MX priority";
  }
  const { content, ttl, priority, proxied } = patch;
  if (content !== undefined || operation === "upsert") {
    if (typeof content !== "string" || !content.trim() || content.length > DNS_CONTENT || /[\r\n]/u.test(content) || content.includes("\0") ||
        (type !== "TXT" && type !== "CAA" && /\s/u.test(content))) return "provide valid DNS record content";
  }
  if (priority !== undefined || (type === "MX" && operation === "upsert")) {
    if (type !== "MX" || typeof priority !== "number" || !Number.isInteger(priority) || priority < 0 || priority > 65535) {
      return "only MX records take a numeric priority from 0 to 65535, required on upsert";
    }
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
  if (!setting || !["http3", "http2", "websockets"].includes(setting) || extra ||
      (write ? value !== "on" && value !== "off" : value !== undefined)) {
    return `choose http3, http2 or websockets${write ? " followed by on or off" : ""}`;
  }
  return { ...domain, setting, ...(value ? { value } : {}) };
}

async function zoneSetting(credentials: Credentials, input: ZoneInput) {
  const { target, zone } = await exactZone(credentials, input);
  const path = `zones/${zone.id}/settings/${input.setting}`;
  const current = record(await granted(target, ZONE_GRANT, token => cloudflare(token, path)));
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
  return { target, zone, grant: ZONE_GRANT, previous: [current.value, current.modified_on],
    preview: { setting: input.setting!, from: text(current.value), to: input.value! },
    request: change ? { path, method: "PATCH", json: { value: input.value } } : undefined,
    result(response) {
      if (change && (response?.id !== input.setting || response?.value !== input.value)) {
        throw new ProviderRequestError(502, "Cloudflare did not confirm the setting change");
      }
      return `${zone.name} ${input.setting} ${change ? "set to" : "already"} ${input.value}`;
    } };
}

async function dnsChange(operation: Exclude<DnsOperation, "list">, credentials: Credentials, input: ZoneInput): Promise<ZonePlan> {
  const { target, zone } = await exactZone(credentials, input);
  const name = recordName(zone.name, input.name!);
  const path = `zones/${zone.id}/dns_records`;
  const query = new URLSearchParams({ name, type: input.type! });
  const matches = await granted(target, ACCESS_GRANT, token => cloudflareList(token, `${path}?${query}`, 100));
  for (const item of matches) {
    if (item.type !== input.type || text(item.name).toLowerCase() !== name ||
        !CLOUDFLARE_ACCOUNT_ID.test(text(item.id)) || (item.zone_id !== undefined && item.zone_id !== zone.id)) {
      throw new ProviderRequestError(502, "Cloudflare returned an unexpected DNS record");
    }
  }
  const selected = input.id ? matches.filter(item => item.id === input.id) : matches;
  if (selected.length > 1) throw new ProviderRequestError(409, "Multiple records match. Use update_dns with a single record ID");
  const current = selected[0];
  if (!current && operation === "update") throw new ProviderRequestError(404, "No matching DNS record for that ID, type and name");
  const id = text(current?.id);
  const deleting = operation === "delete";
  const patch = input.change ? JSON.parse(input.change) as Record<string, unknown> : {};
  if (current?.proxied === true && patch.proxied !== false && patch.ttl !== undefined && patch.ttl !== 1) {
    throw new ProviderRequestError(400, "A proxied record needs automatic TTL. Set proxied to false for a custom TTL");
  }
  const method = deleting ? "DELETE" : current ? "PATCH" : "POST";
  const change = deleting ? !!current : !current || Object.entries(patch).some(([key, value]) => current[key] !== value);
  const json = current ? patch : { type: input.type, name, ttl: 1, ...patch };
  const label = `${input.type} ${name}`;
  return { target, zone, grant: ACCESS_GRANT,
    previous: current ? [id, current.content, current.ttl, current.proxied, current.priority, current.modified_on] : null,
    preview: { operation: change ? method : "unchanged", record: label, id: id || input.id || "new",
      ...(input.change ? { changes: input.change } : {}) },
    request: change ? { method, path: current ? `${path}/${id}` : path, ...(deleting ? {} : { json }) } : undefined,
    result(response) {
      if (!change) return `${label} ${id || input.id} ${deleting ? "already absent" : "unchanged"}`;
      const confirmed = text(response?.id);
      if (!CLOUDFLARE_ACCOUNT_ID.test(confirmed) || (current && confirmed !== id) ||
          (!deleting && (response?.type !== input.type || text(response?.name).toLowerCase() !== name))) {
        throw new ProviderRequestError(502, "Cloudflare did not confirm the requested DNS record");
      }
      return `${deleting ? "Deleted" : current ? "Updated" : "Added"} ${label} ${confirmed}`;
    } };
}

/* Resolve the account and exact record both at approval and again at execution.
 * The approval retains a digest, never the previous DNS payload or credentials. */
function zoneWrite(parse: ConnectorAction["parse"], plan: (credentials: Credentials, input: ZoneInput) => Promise<ZonePlan>): ConnectorAction {
  async function resolve(credentials: Credentials, input: ZoneInput) {
    const resolved = await plan(credentials, input);
    const { target, zone, previous, request } = resolved;
    const snapshot = await sha256Hex(JSON.stringify([target.account, zone.id, previous, request]));
    return { ...resolved, snapshot };
  }
  return {
    effect: "write", requires: ZONE_CREDENTIALS, parse,
    async prepare({ credentials }, input) {
      const { target, zone, preview, snapshot } = await resolve(credentials, input);
      return { ...input, account: target.account, snapshot,
        preview: JSON.stringify({ account: target.account, zone: zone.name, ...preview }) };
    },
    async execute({ credentials, authorizeWrite }, input) {
      const { target, zone, snapshot, request, result, grant } = await resolve(credentials, input);
      if (input.snapshot && input.snapshot !== snapshot) throw new ProviderRequestError(409, "Cloudflare state changed. Review the new target before retrying");
      const response = request && await granted(target, grant, async token => {
        await authorizeWrite?.();
        return record(await cloudflare(token, request.path, { method: request.method, json: request.json }));
      });
      return { summary: result(response), url: `https://dash.cloudflare.com/${target.account}/${zone.name}` };
    },
  };
}

function dnsWrite(operation: Exclude<DnsOperation, "list">): ConnectorAction {
  return zoneWrite(statement => parseDns(operation, statement), (credentials, input) => dnsChange(operation, credentials, input));
}

export const CLOUDFLARE_ACTIONS: Record<string, ConnectorAction> = {
  list_accounts: {
    effect: "read",
    requires: ["logins|oauthToken|apiToken"],
    parse: (statement) => statement.target.trim() === "*" ? {} : "list them with @cloudflare:list_accounts:*",
    async execute({ credentials }) {
      const { targets: reached, refused } = await reach(credentials);
      if (!reached.length && refused) throw new ProviderRequestError(403, `Cloudflare refused every connected login: ${refused}`);
      const fallback = credentials.accountId?.trim().toLowerCase();
      const lines = reached.map((target) => `${target.account}  ${oneLine(target.name, 80)}${target.account === fallback ? "  (default)" : ""}`);
      return { summary: `${reached.length} Cloudflare accounts reachable${refused ? "; a connected login was refused, reconnect it in Apps → Cloudflare" : ""}` +
        (lines.length ? `\n${quoteRetrievedText(lines.join("\n"))}` : "") };
    },
  },
  query_logs: {
    effect: "read",
    requires: ["logins|oauthToken|apiToken"],
    parse(statement) {
      const target = workerTarget(statement, "@cloudflare:query_logs:[<account id>/]<worker> [minutes] [error|warn|log]");
      if (typeof target === "string") return target;
      const words = statement.text.trim().toLowerCase().split(/\s+/u).filter(Boolean);
      const minutes = words.find((word) => /^[1-9][0-9]{0,5}$/u.test(word)) ?? "60";
      const level = words.find((word) => ["error", "warn", "log", "info"].includes(word)) ?? "error";
      if (Number(minutes) > MAX_WINDOW_MINUTES) return `the window is at most ${MAX_WINDOW_MINUTES} minutes`;
      return { ...target, minutes, level };
    },
    execute: ({ credentials }, input) => queryLogs(credentials, input),
  },
  list_deployments: {
    effect: "read",
    requires: ["logins|oauthToken|apiToken"],
    parse: (statement) => workerTarget(statement, "@cloudflare:list_deployments:[<account id>/]<worker>"),
    async execute({ credentials }, input) {
      const target = await cloudflareTarget(credentials, input.account);
      const listed = (await deployments(target, input.script!)).slice(0, 5);
      const lines = listed.map((deployment) => `${deployment.createdOn} · ${deployment.versions
        .map((version) => `${version.version_id} ${version.percentage}%`).join(", ")}${deployment.message
        ? ` · ${oneLine(deployment.message, 120)}` : ""}`);
      return { summary: `${input.script}: ${listed.length} recent deployments` +
        (lines.length ? `\n${quoteRetrievedText(lines.join("\n"))}` : ""),
        url: dashboard(target.account, input.script!, "deployments") };
    },
  },
  rollback: {
    effect: "write",
    requires: ["logins|oauthToken|apiToken"],
    parse(statement) {
      const target = workerTarget(statement, "@cloudflare:rollback:[<account id>/]<worker> [version id] [reason]");
      if (typeof target === "string") return target;
      const [first = "", ...rest] = statement.text.trim().split(/\s+/u);
      const version = VERSION.test(first.toLowerCase()) ? first.toLowerCase() : "";
      const reason = (version ? rest.join(" ") : statement.text).trim();
      return { ...target, version, reason: reason.slice(0, 100) };
    },
    async execute({ credentials }, input) {
      const target = await cloudflareTarget(credentials, input.account);
      const history = await deployments(target, input.script!);
      const versions = input.version
        ? [{ version_id: input.version, percentage: 100 }]
        : history[1]?.versions;
      if (!versions) throw new ProviderRequestError(409, `${input.script} has no earlier deployment to roll back to`);
      await cloudflare(target.token, `accounts/${target.account}/workers/scripts/${input.script}/deployments`, {
        method: "POST", json: { strategy: "percentage", versions,
          annotations: { "workers/message": `xMatrix rollback${input.reason ? `: ${input.reason}` : ""}` } } });
      return { summary: `Rolled ${input.script} back to ${versions.map((version) => version.version_id).join(", ")}`,
        url: dashboard(target.account, input.script!, "deployments") };
    },
  },
  list_databases: {
    effect: "read",
    requires: ["logins|oauthToken|apiToken"],
    parse(statement): Record<string, string> | string {
      const value = statement.target.trim().toLowerCase();
      if (value === "*") return {};
      return CLOUDFLARE_ACCOUNT_ID.test(value) ? { account: value } : "name an account: @cloudflare:list_databases:<account id>|*";
    },
    async execute({ credentials }, input) {
      const target = await cloudflareTarget(credentials, input.account);
      const databases = await granted(target, D1_GRANT, (token) => cloudflareList(token, `accounts/${target.account}/d1/database`, 100));
      /* The list endpoint reports num_tables as 0 for every database, so only the size is shown. */
      const lines = databases.map((database) => `${oneLine(text(database.name), 64)}  ${text(database.uuid)}` +
        `${Number(database.file_size) > 0 ? `  ${(Number(database.file_size) / 1_048_576).toFixed(1)} MiB` : ""}`);
      return { summary: `${oneLine(target.name, 80)}: ${databases.length} D1 databases` +
        (lines.length ? `\n${quoteRetrievedText(lines.join("\n"))}` : ""),
        url: `https://dash.cloudflare.com/${target.account}/workers/d1` };
    },
  },
  query_database: {
    effect: "read",
    requires: ["logins|oauthToken|apiToken"],
    parse(statement) {
      const { account, rest } = splitAccount(statement.target.trim());
      if (!DATABASE.test(rest)) return "name a database: @cloudflare:query_database:[<account id>/]<database> <SELECT …>";
      const refused = readOnlySql(statement.text);
      if (refused) return refused;
      return { database: rest, sql: statement.text.trim(), ...(account ? { account } : {}) };
    },
    async execute({ credentials }, input) {
      const target = await cloudflareTarget(credentials, input.account);
      const { database, result } = await granted(target, D1_GRANT, async (token) => {
        const found = await databaseId(target, token, input.database!);
        return { database: found, result: await cloudflare(token, `accounts/${target.account}/d1/database/${found.id}/query`,
          { method: "POST", json: { sql: input.sql }, timeoutMs: D1_QUERY_TIMEOUT_MS }) };
      });
      const first = record(Array.isArray(result) ? result[0] : undefined);
      const rows = (Array.isArray(first.results) ? first.results : []).map(record);
      const columns = [...new Set(rows.flatMap((row) => Object.keys(row)))];
      const shown = rows.slice(0, QUERY_ROWS);
      const table = alignedTable([columns.map((column) => cell(column)),
        ...shown.map((row) => columns.map((column) => cell(row[column])))]);
      const read = Number(record(first.meta).rows_read);
      return { summary: `${database.name}: ${rows.length} ${rows.length === 1 ? "row" : "rows"}${rows.length > shown.length ? `, first ${shown.length} shown` : ""}` +
        `${Number.isFinite(read) ? ` (${read} rows read)` : ""}` +
        (columns.length ? `\n${quoteRetrievedText(table, QUERY_OUTPUT)}` : ""),
        url: `https://dash.cloudflare.com/${target.account}/workers/d1/databases/${database.id}`,
        data: { rows: shown.map((row) => boundedJsonValue(row)) } };
    },
  },
  list_zones: {
    effect: "read",
    requires: ["logins|oauthToken|apiToken"],
    parse: (statement) => namedAccount(statement, "name an account: @cloudflare:list_zones:<account id>|*"),
    async execute({ credentials }, input) {
      const target = await cloudflareTarget(credentials, input.account);
      const zones = await granted(target, ACCESS_GRANT, (token) => cloudflareList(token, `zones?account.id=${target.account}`, 100));
      const lines = zones.slice(0, 50).map((zone) => `${text(zone.name)}  ${text(zone.id)}  ${text(zone.status)}`);
      return { summary: `${oneLine(target.name, 80)}: ${zones.length} zones` +
        (lines.length ? `\n${quoteRetrievedText(lines.join("\n"))}` : ""),
        url: `https://dash.cloudflare.com/${target.account}` };
    },
  },
  create_zone: {
    effect: "write",
    requires: ["logins|oauthToken|apiToken"],
    parse: (statement) => namedDomain(statement, "name a zone: @cloudflare:create_zone:[<account id>/]<domain>"),
    async execute({ credentials }, input) {
      const target = await cloudflareTarget(credentials, input.account);
      const existing = (await zonesNamed(target, input.domain!)).find((zone) => text(zone.name).toLowerCase() === input.domain);
      if (existing) return { summary: `${input.domain} already has zone ${text(existing.id)}`,
        url: `https://dash.cloudflare.com/${target.account}/${text(existing.id)}` };
      const created = record(await granted(target, ACCESS_GRANT, (token) => cloudflare(token, "zones", { method: "POST", json: {
        name: input.domain, account: { id: target.account }, type: "full" } })));
      return { summary: `Created zone ${text(created.name) || input.domain} ${text(created.id)}`,
        url: `https://dash.cloudflare.com/${target.account}/${text(created.id)}` };
    },
  },
  update_dns: dnsWrite("update"),
  upsert_dns: dnsWrite("upsert"),
  delete_dns: dnsWrite("delete"),
  read_zone_setting: {
    effect: "read", requires: ZONE_CREDENTIALS, parse: statement => parseSetting(statement, false),
    async execute({ credentials }, input) {
      const { current, zone } = await zoneSetting(credentials, input);
      return { summary: `${zone.name} ${input.setting} = ${current.value} (editable=${current.editable})`,
        data: { zone: zone.name, setting: input.setting, value: current.value, editable: current.editable } };
    },
  },
  update_zone_setting: zoneWrite(statement => parseSetting(statement, true), settingChange),
  list_dns: {
    effect: "read", requires: ZONE_CREDENTIALS, parse: statement => parseDns("list", statement),
    async execute({ credentials }, input) {
      const { target, zone } = await hostedZone(credentials, input.account, input.domain!);
      const filter = input.type ? `?type=${input.type}&name=${encodeURIComponent(recordName(zone.name, input.name!))}` : "";
      const records = await granted(target, ACCESS_GRANT, (token) => cloudflareList(token, `zones/${zone.id}/dns_records${filter}`, 100));
      const lines = records.slice(0, 50).map(item => `${text(item.type)}  ${text(item.name)}  ${oneLine(text(item.content), 180)}` +
        `  id=${text(item.id)} ttl=${text(item.ttl)}` + (typeof item.proxied === "boolean" ? ` proxied=${item.proxied}` : "") +
        (typeof item.priority === "number" ? ` priority=${item.priority}` : ""));
      return { summary: `${zone.name}: ${records.length} DNS records` +
        (lines.length ? `\n${quoteRetrievedText(lines.join("\n"))}` : ""),
        url: `https://dash.cloudflare.com/${target.account}/${zone.id}/dns/records` };
    },
  },
  put_dns: {
    effect: "write",
    requires: ["logins|oauthToken|apiToken"],
    parse(statement) {
      const usage = "name a record: @cloudflare:put_dns:[<account id>/]<zone> <TYPE> <name> <content> [proxied]";
      const { account, rest } = splitAccount(statement.target.trim().toLowerCase());
      const parts = statement.text.trim().match(/^([A-Za-z]+)\s+(\S+)\s+(\S[\s\S]*)$/u);
      if (!DOMAIN.test(rest) || !parts) return usage;
      const type = parts[1]!.toUpperCase();
      const name = parts[2]!.toLowerCase();
      /* An A, AAAA or CNAME record may go through Cloudflare's proxy; a Pages branch hostname needs it. */
      const proxiedWord = PROXIABLE.has(type) ? parts[3]!.trim().match(/^(\S+)\s+proxied$/iu) : null;
      const content = proxiedWord ? proxiedWord[1]! : parts[3]!.trim();
      if (!DNS_TYPE.test(type) || !DNS_LABEL.test(name) || content.length > DNS_CONTENT || /[\r\n]/u.test(content)) return usage;
      if (PROXIABLE.has(type) && /\s/u.test(content)) return usage;
      return { domain: rest, type, name, content, ...(proxiedWord ? { proxied: "1" } : {}), ...(account ? { account } : {}) };
    },
    async execute({ credentials }, input) {
      const { target, zone } = await hostedZone(credentials, input.account, input.domain!);
      const fqdn = recordName(zone.name, input.name!);
      const written = dnsContent(input.type!, input.content!);
      const listed = await granted(target, ACCESS_GRANT, (token) => cloudflareList(token,
        `zones/${zone.id}/dns_records?type=${input.type}&name=${encodeURIComponent(fqdn)}`, 100));
      if (listed.some((item) => text(item.content) === written.content && (written.priority === undefined || Number(item.priority) === written.priority))) {
        return { summary: `${input.type} ${fqdn} already has that content`,
          url: `https://dash.cloudflare.com/${target.account}/${zone.id}/dns/records` };
      }
      await granted(target, ACCESS_GRANT, (token) => cloudflare(token, `zones/${zone.id}/dns_records`, { method: "POST", json: {
        type: input.type, name: fqdn, content: written.content, ttl: 1,
        ...(written.priority === undefined ? {} : { priority: written.priority }),
        ...(PROXIABLE.has(input.type!) ? { proxied: input.proxied === "1" } : {}) } }));
      return { summary: `Added ${input.type} ${fqdn}${input.proxied === "1" ? " (proxied)" : ""}`,
        url: `https://dash.cloudflare.com/${target.account}/${zone.id}/dns/records` };
    },
  },
  list_domains: {
    effect: "read",
    requires: ["logins|oauthToken|apiToken"],
    parse: (statement) => namedAccount(statement, "name an account: @cloudflare:list_domains:<account id>|*"),
    async execute({ credentials }, input) {
      const target = await cloudflareTarget(credentials, input.account);
      const domains = await registrarDomains(target);
      const lines = domains.slice(0, 50).map((domain) => `${text(domain.domain_name) || text(domain.name)}  ${text(domain.status)}` +
        `${text(domain.expires_at) ? `  expires ${text(domain.expires_at)}` : ""}` +
        `${domain.auto_renew === true ? "  auto-renew" : domain.auto_renew === false ? "  no auto-renew" : ""}`);
      return { summary: `${oneLine(target.name, 80)}: ${domains.length} registered domains` +
        (lines.length ? `\n${quoteRetrievedText(lines.join("\n"))}` : ""),
        url: `https://dash.cloudflare.com/${target.account}/domains/registrations` };
    },
  },
  check_domain: {
    effect: "read",
    requires: ["logins|oauthToken|apiToken"],
    parse: (statement) => namedDomain(statement, "name a domain: @cloudflare:check_domain:[<account id>/]<domain>"),
    async execute({ credentials }, input) {
      const target = await cloudflareTarget(credentials, input.account);
      const row = await domainCheck(target, input.domain!);
      const { cost, renewal, currency } = domainPrice(row);
      return { summary: `${input.domain}: ${row.registrable === true ? "registrable" : "not registrable"}` +
        `${text(row.tier) ? ` ${text(row.tier)}` : ""}` +
        `${text(row.reason) ? ` (${text(row.reason)})` : ""}` +
        `${cost ? `, ${currency} ${cost} to register` : ""}` +
        `${renewal ? `, ${currency} ${renewal} to renew` : ""}`,
        url: `https://dash.cloudflare.com/${target.account}/domains/registrations` };
    },
  },
  register_domain: {
    effect: "write",
    requires: ["logins|oauthToken|apiToken"],
    parse: (statement) => namedDomain(statement, "name a domain: @cloudflare:register_domain:[<account id>/]<domain>"),
    async execute({ credentials }, input) {
      const target = await cloudflareTarget(credentials, input.account);
      const row = await domainCheck(target, input.domain!);
      if (row.registrable !== true) {
        throw new ProviderRequestError(409, `${input.domain} is not registrable${text(row.reason) ? `: ${text(row.reason)}` : ""}`);
      }
      if (text(row.tier) === "premium") throw new ProviderRequestError(409, `${input.domain} is premium; this command registers standard domains only`);
      const { cost, renewal, currency } = domainPrice(row);
      const created = record(await granted(target, ACCESS_GRANT, (token) => cloudflare(token, `accounts/${target.account}/registrar/registrations`,
        { method: "POST", json: { domain_name: input.domain, auto_renew: true }, timeoutMs: 25_000 })));
      const failure = record(created.error);
      const state = text(created.state) || "submitted";
      if (state === "failed" || state === "action_required" || state === "blocked") {
        throw new ProviderRequestError(502, `${input.domain}: registration ${state}${text(failure.message) ? `: ${text(failure.message)}` : ""}`);
      }
      return { summary: `${input.domain}: registration ${state}` +
        `${cost ? `, ${currency} ${cost} now` : ""}` +
        `${renewal ? `, renews at ${currency} ${renewal}` : ""}, auto-renew on`,
        url: `https://dash.cloudflare.com/${target.account}/domains/registrations` };
    },
  },
  list_workers: {
    effect: "read",
    requires: ["logins|oauthToken|apiToken"],
    parse: (statement) => namedAccount(statement, "name an account: @cloudflare:list_workers:<account id>|*"),
    async execute({ credentials }, input) {
      const target = await cloudflareTarget(credentials, input.account);
      const scripts = await granted(target, ACCESS_GRANT, (token) => cloudflareList(token, `accounts/${target.account}/workers/scripts`, 100));
      const lines = scripts.slice(0, 50).map((script) => text(script.id));
      return { summary: `${oneLine(target.name, 80)}: ${scripts.length} Workers` +
        (lines.length ? `\n${quoteRetrievedText(lines.join("\n"))}` : ""),
        url: `https://dash.cloudflare.com/${target.account}/workers/overview` };
    },
  },
  list_worker_secrets: {
    effect: "read",
    requires: ["logins|oauthToken|apiToken"],
    parse: (statement) => workerTarget(statement, "@cloudflare:list_worker_secrets:[<account id>/]<worker>"),
    async execute({ credentials }, input) {
      const target = await cloudflareTarget(credentials, input.account);
      const listed = await granted(target, WORKERS_GRANT, (token) =>
        cloudflare(token, `accounts/${target.account}/workers/scripts/${encodeURIComponent(input.script!)}/secrets`));
      const rows = (Array.isArray(listed) ? listed : []).map(record)
        .map((item) => ({ name: text(item.name), type: text(item.type) || "secret_text" }))
        .filter((item) => SECRET_NAME.test(item.name));
      const lines = rows.slice(0, 100).map((item) => `${item.name}  ${item.type}`);
      return {
        summary: `${input.script}: ${rows.length} secret${rows.length === 1 ? "" : "s"}` +
          (lines.length ? `\n${quoteRetrievedText(lines.join("\n"))}` : ""),
        url: `https://dash.cloudflare.com/${target.account}/workers/services/view/${input.script}/production/settings`,
      };
    },
  },
  put_worker_secret: {
    effect: "write",
    requires: ["logins|oauthToken|apiToken"],
    parse(statement) {
      const usage = "name a Worker, secret name, and value: @cloudflare:put_worker_secret:[<account id>/]<worker> <NAME> <value>";
      const target = workerTarget(statement, "@cloudflare:put_worker_secret:[<account id>/]<worker> <NAME> <value>");
      if (typeof target === "string") return target;
      const parts = statement.text.trim().match(/^(\S+)\s+([\s\S]+)$/u);
      if (!parts) return usage;
      const name = parts[1]!;
      const value = parts[2]!.trim();
      if (!SECRET_NAME.test(name) || !value || /[\r\n\p{Cc}]/u.test(value) || utf8ByteLength(value) > MAX_SECRET_BYTES) {
        return usage;
      }
      return { ...target, name, value };
    },
    async execute({ credentials }, input) {
      const target = await cloudflareTarget(credentials, input.account);
      await granted(target, WORKERS_GRANT, (token) =>
        cloudflare(token, `accounts/${target.account}/workers/scripts/${encodeURIComponent(input.script!)}/secrets`, {
          method: "PUT",
          json: { name: input.name, text: input.value, type: "secret_text" },
        }));
      return {
        summary: `Set secret ${input.name} on Worker ${input.script} (${input.value!.length} chars).`,
        url: `https://dash.cloudflare.com/${target.account}/workers/services/view/${input.script}/production/settings`,
      };
    },
  },
  attach_domain: {
    effect: "write",
    requires: ["logins|oauthToken|apiToken"],
    parse(statement) {
      const usage = "name a hostname and Worker: @cloudflare:attach_domain:[<account id>/]<hostname> <worker>";
      const { account, rest } = splitAccount(statement.target.trim().toLowerCase());
      const worker = statement.text.trim().toLowerCase();
      if (!DOMAIN.test(rest) || !SCRIPT.test(worker)) return usage;
      const parsed: Record<string, string> = { domain: rest, worker };
      if (account) parsed.account = account;
      return parsed;
    },
    async execute({ credentials }, input) {
      const { target, zone } = await hostedZone(credentials, input.account, input.domain!);
      const attached = record(await granted(target, ACCESS_GRANT, (token) => cloudflare(token, `accounts/${target.account}/workers/domains`,
        { method: "PUT", json: { hostname: input.domain, service: input.worker, environment: "production", enabled: true, zone_id: zone.id, zone_name: zone.name } })));
      return { summary: `Attached ${text(attached.hostname) || input.domain} to ${text(attached.service) || input.worker}`,
        url: `https://dash.cloudflare.com/${target.account}/workers/services/view/${input.worker}/production/domains` };
    },
  },
  send_email: {
    effect: "write",
    requires: ["logins|oauthToken|apiToken"],
    parse(statement) {
      const usage = "name recipient, sender, subject and body: @cloudflare:send_email:[<account id>/]<to address> from:<sender address> [reply_to:<address>] <subject>\\n<body>";
      const { account, rest } = splitAccount(statement.target.trim());
      const to = emailAddress(rest);
      if (!to || to !== rest) return usage;
      const bodyText = requireText(statement);
      if (!bodyText) return usage;
      let remainder = bodyText;
      let from = "";
      let replyTo = "";
      for (;;) {
        const option = remainder.match(/^(from|reply_to):(\S+)(?:\s+|$)/iu);
        if (!option) break;
        const key = option[1]!.toLowerCase();
        const parsed = emailAddress(option[2]!);
        if (!parsed) return usage;
        if (key === "from") {
          if (from) return usage;
          from = parsed;
        } else {
          if (replyTo) return usage;
          replyTo = parsed;
        }
        remainder = remainder.slice(option[0].length);
      }
      if (!from) return usage;
      const { title: subject, body } = titleAndBody(remainder);
      if (!subject || !body || /[\r\n\p{Cc}]/u.test(subject)) return usage;
      return {
        ...(account ? { account } : {}),
        to,
        from,
        ...(replyTo ? { replyTo } : {}),
        subject,
        body,
      };
    },
    async prepare({ credentials }, input) {
      const target = await cloudflareTarget(credentials, input.account);
      return { ...input, account: target.account, accountName: oneLine(target.name, 80) };
    },
    async execute({ credentials, authorizeWrite }, input) {
      const target = await cloudflareTarget(credentials, input.account);
      await authorizeWrite?.();
      const sent = record(await granted(target, EMAIL_SENDING_GRANT, (token) =>
        cloudflare(token, `accounts/${target.account}/email/sending/send`, {
          method: "POST",
          json: {
            from: input.from,
            to: input.to,
            ...(input.replyTo ? { reply_to: input.replyTo } : {}),
            subject: input.subject,
            text: input.body,
          },
        })));
      const delivered = stringList(sent.delivered);
      const queued = stringList(sent.queued);
      const bounced = stringList(sent.permanent_bounces);
      const suppressed = stringList(sent.suppressed_recipients);
      if (!delivered.length && !queued.length && (bounced.length || suppressed.length)) {
        const reasons = [
          bounced.length ? `permanently bounced (${bounced.join(", ")})` : "",
          suppressed.length ? `suppressed (${suppressed.join(", ")})` : "",
        ].filter(Boolean);
        throw new ProviderRequestError(502, `Cloudflare did not accept email to ${input.to}: ${reasons.join("; ")}`);
      }
      const status = delivered.length ? "delivered" : queued.length ? "queued" : "accepted";
      const messageId = text(sent.message_id);
      return {
        summary: `Sent email via Cloudflare (${status}${messageId ? `, message ${messageId}` : ""}) from ${input.from} to ${input.to}.`,
        url: `https://dash.cloudflare.com/${target.account}/email/sending`,
      };
    },
  },
};
