import {
  cf_build_query_logs_body, cf_check_alert_type, cf_check_api_payload, cf_dns_confirm_result, cf_dns_plan_change,
  cf_format_d1_query, cf_format_deployments, cf_format_domain_check, cf_format_grant_refusal, cf_format_list_response,
  cf_format_query_logs, cf_format_register_domain, cf_format_send_email_result, cf_parse_action, cf_parse_deployments,
  cf_plan_policy_sync, cf_plan_put_dns, cf_plan_register_domain, cf_plan_rollback, cf_read_only_sql, cf_select_target,
  cf_setting_confirm_result, cf_setting_plan_change, cf_split_account, cf_verify_exact_zone, cf_zone_suffixes,
} from "#mbt/connectors_core";
import { sha256Hex } from "@xmatrix/protocol";
import { shieldJson, unshieldValue } from "../mbt-json";
import { CLOUDFLARE_ACCOUNT_ID, cloudflareSource } from "./cloudflare-events";
import { addCloudflareLogin, parseCloudflareLogins, type CloudflareAccountRef } from "./cloudflare-logins";
import { connectorIngressUrl } from "./credentials";
import { oneLine, record, text } from "./event-format";
import { ConnectorRemedy, providerJson, ProviderRequestError, providerUrl } from "./http";
import type { ConnectorAction, ConnectorActionResult, ConnectorSubscriptionSync } from "./provider";

const DATABASE_ID = /^[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12}$/u;
const MAX_PAGES = 100;
const D1_QUERY_TIMEOUT_MS = 35_000;
const D1_GRANT = "D1 read access", ACCESS_GRANT = "zone, DNS and registrar access", WORKERS_GRANT = "Workers script edit access",
  EMAIL_SENDING_GRANT = "Email Sending write access", ZONE_GRANT = "Zone Settings Read and Write access";
const CF_REQUIRES = ["logins|oauthToken|apiToken"];
const destinationName = (spaceId: string) => `xMatrix · ${spaceId}`;
const dashboard = (account: string, script: string, page: string) => `https://dash.cloudflare.com/${account}/workers/services/view/${script}/production/${page}`;
const recordName = (zone: string, name: string) => name === "@" || name === zone ? zone : name.endsWith(`.${zone}`) ? name : `${name}.${zone}`;

type Credentials = Readonly<Record<string, string>>;
export interface CloudflareTarget { account: string; name: string; token: string; tokens: string[]; labels: string[] }

function logins(credentials: Credentials): { token: string; label: string }[] {
  const list = parseCloudflareLogins(credentials.logins).map((l) => ({ token: l.accessToken, label: `connected ${l.connectedAt.slice(0, 10)}` }));
  if (credentials.oauthToken) list.push({ token: credentials.oauthToken, label: "connected before logins were listed" });
  if (credentials.apiToken) list.push({ token: credentials.apiToken, label: "the pasted API token" });
  if (!list.length) throw new ConnectorRemedy(401, "Connect Cloudflare first", { kind: "reconnect" });
  return list;
}

async function cloudflarePayload(token: string, path: string, init: RequestInit & { json?: unknown; timeoutMs?: number } = {}): Promise<Record<string, unknown>> {
  const payload = await providerJson(providerUrl("https://api.cloudflare.com/client/v4/", path), { ...init, headers: { authorization: `Bearer ${token}` } });
  const check = cf_check_api_payload(shieldJson(payload).json);
  if (!check.ok) throw new ProviderRequestError(check.status, check.error, "provider_status");
  return payload;
}

const cloudflare = async (token: string, path: string, init: RequestInit & { json?: unknown; timeoutMs?: number } = {}) =>
  (await cloudflarePayload(token, path, init)).result;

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

export async function cloudflareAccounts(token: string): Promise<CloudflareAccountRef[]> {
  return (await cloudflareList(token, "accounts", 50))
    .map((account) => ({ id: text(account.id).toLowerCase(), name: text(account.name) }))
    .filter((account) => CLOUDFLARE_ACCOUNT_ID.test(account.id));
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
      if (known) { known.tokens.push(login.token); known.labels.push(login.label); }
      else found.set(account.id, { account: account.id, name: account.name, token: login.token, tokens: [login.token], labels: [login.label] });
    }
  }
  return { targets: [...found.values()], ...(refused ? { refused } : {}) };
}

export async function cloudflareTarget(credentials: Credentials, named?: string): Promise<CloudflareTarget> {
  const { targets: reached, refused } = await reach(credentials);
  const res = cf_select_target(shieldJson({
    targets: reached.map(t => ({ account: t.account })), refused: refused ?? "", named: named ?? "", defaultAccountId: credentials.accountId ?? "",
  }).json);
  if (!res.ok) throw new ProviderRequestError(res.status, res.error);
  return reached[(JSON.parse(res.payload_json) as { index: number }).index]!;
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

export async function connectCloudflareLogin(stored: Credentials, grant: Readonly<Record<string, string | null>>, actorUserId: string): Promise<Record<string, string | null>> {
  const accessToken = grant.oauthToken ?? "";
  if (!accessToken) throw new ProviderRequestError(400, "Cloudflare did not issue a token; restart Connect");
  const legacyAccounts = stored.oauthToken ? await cloudflareAccounts(stored.oauthToken).catch(() => []) : [];
  return addCloudflareLogin(stored, {
    accessToken, refreshToken: grant.oauthRefreshToken ?? "", expiresAt: Number(grant.oauthExpiresAt) || Date.now(),
    accounts: await cloudflareAccounts(accessToken), legacyAccounts, actorUserId,
  });
}

/** @testonly */
export function readOnlySql(sql: string): string | undefined { return cf_read_only_sql(sql) || undefined; }

async function granted<T>(target: CloudflareTarget, grant: string, call: (token: string) => Promise<T>): Promise<T> {
  let refusal: ProviderRequestError | undefined;
  for (const token of target.tokens) {
    try { return await call(token); } catch (error) {
      if (!(error instanceof ProviderRequestError && (error.failureKind === "http_status" || error.failureKind === "provider_status") && (error.status === 401 || error.status === 403))) throw error;
      refusal ??= error;
    }
  }
  throw new ProviderRequestError(403, cf_format_grant_refusal(shieldJson({
    refusalMessage: refusal?.message ?? "", grant, targetName: target.name, account: target.account, labels: target.labels, tokenCount: target.tokens.length,
  }).json));
}

async function destination(target: CloudflareTarget, secret: string | undefined, url: string, spaceId: string): Promise<string> {
  if (!secret) throw new ProviderRequestError(409, "The connection has no webhook secret; reconnect Cloudflare");
  const hooks = `accounts/${target.account}/alerting/v3/destinations/webhooks`, body = { name: destinationName(spaceId), url, secret };
  const listed = await cloudflare(target.token, hooks);
  const existing = text((Array.isArray(listed) ? listed : []).map(record).find((h) => text(h.url) === url)?.id);
  if (existing) { await cloudflare(target.token, `${hooks}/${encodeURIComponent(existing)}`, { method: "PUT", json: body }); return existing; }
  const created = record(await cloudflare(target.token, hooks, { method: "POST", json: body }));
  if (!text(created.id)) throw new ProviderRequestError(502, "Cloudflare did not return the webhook destination");
  return text(created.id);
}

const removePolicies = async (target: CloudflareTarget, ids: string[]) => {
  for (const id of ids) await cloudflare(target.token, `accounts/${target.account}/alerting/v3/policies/${encodeURIComponent(id)}`, { method: "DELETE" });
};

export const CLOUDFLARE_SUBSCRIPTIONS: ConnectorSubscriptionSync = {
  async sync({ env, spaceId, credentials, source, subscribed }) {
    if (source === "*") return undefined;
    const origin = env.HUB_URL?.trim();
    if (!origin || !credentials.ingressKey) throw new ProviderRequestError(503, "Cloudflare ingress is not configured");
    const { account: named, rest: alertType } = JSON.parse(cf_split_account(source)) as { account?: string; rest: string };
    const target = await cloudflareTarget(credentials, named);
    if (cloudflareSource(credentials, target.account, alertType) !== source) {
      return named ? `${named} is this connection's default account; subscribe to ${alertType}`
        : `this connection has no default account; subscribe to ${target.account}/${alertType} or set Account ID`;
    }
    const listedPolicies = await cloudflare(target.token, `accounts/${target.account}/alerting/v3/policies`);
    const policiesJson = shieldJson(Array.isArray(listedPolicies) ? listedPolicies : []).json;
    if (!subscribed) {
      await removePolicies(target, (JSON.parse(cf_plan_policy_sync(alertType, spaceId, "", policiesJson)) as { matchingIds: string[] }).matchingIds);
      return undefined;
    }
    const invalidAlert = cf_check_alert_type(alertType, shieldJson(record(await cloudflare(target.token, `accounts/${target.account}/alerting/v3/available_alerts`))).json);
    if (invalidAlert) return invalidAlert;
    const hook = await destination(target, credentials.webhookSecret, connectorIngressUrl(origin, "cloudflare", spaceId, credentials.ingressKey), spaceId);
    const plan = JSON.parse(cf_plan_policy_sync(alertType, spaceId, hook, policiesJson)) as { matchingIds: string[]; alreadyRoutes: boolean; createBody: Record<string, unknown> };
    if (plan.alreadyRoutes) return undefined;
    await removePolicies(target, plan.matchingIds);
    await cloudflare(target.token, `accounts/${target.account}/alerting/v3/policies`, { method: "POST", json: plan.createBody });
    return undefined;
  },
};

const parseAction = (action: string): ConnectorAction["parse"] => (statement) => {
  const res = cf_parse_action(action, statement.target, statement.text);
  return res.ok ? JSON.parse(res.payload_json) as Record<string, string> : res.error;
};

const zonesNamed = (target: CloudflareTarget, name: string) =>
  granted(target, ACCESS_GRANT, (token) => cloudflareList(token, `zones?account.id=${target.account}&name=${encodeURIComponent(name)}`, 20));

async function hostedZone(credentials: Credentials, account: string | undefined, hostname: string) {
  const target = await cloudflareTarget(credentials, account);
  for (const name of cf_zone_suffixes(hostname)) {
    const found = (await zonesNamed(target, name)).find((z) => text(z.name).toLowerCase() === name);
    const id = text(found?.id);
    if (found && CLOUDFLARE_ACCOUNT_ID.test(id)) return { target, zone: { id, name } };
  }
  throw new ProviderRequestError(404, `No Cloudflare zone contains ${hostname}`);
}

async function exactZone(credentials: Credentials, input: Record<string, string>) {
  const target = await cloudflareTarget(credentials, input.account);
  const res = cf_verify_exact_zone(input.domain!, target.account, shieldJson(await zonesNamed(target, input.domain!)).json);
  if (!res.ok) throw new ProviderRequestError(res.status, res.error);
  return { target, zone: JSON.parse(res.payload_json) as { id: string; name: string } };
}

async function deployments(target: CloudflareTarget, name: string) {
  const { json, shielded } = shieldJson(record(await cloudflare(target.token, `accounts/${target.account}/workers/scripts/${name}/deployments`)));
  return unshieldValue(JSON.parse(cf_parse_deployments(json)) as Array<{ id: string; createdOn: string; message: string; versions: Array<{ version_id: string; percentage: number }> }>, shielded);
}

async function databaseId(target: CloudflareTarget, token: string, database: string): Promise<{ id: string; name: string }> {
  if (DATABASE_ID.test(database)) return { id: database, name: database };
  const listed = await cloudflare(token, `accounts/${target.account}/d1/database?name=${encodeURIComponent(database)}&per_page=10`);
  const found = (Array.isArray(listed) ? listed : []).map(record).find((i) => text(i.name) === database);
  if (!found || !DATABASE_ID.test(text(found.uuid))) throw new ProviderRequestError(404, `Account ${target.account} has no D1 database named ${database}`);
  return { id: text(found.uuid), name: database };
}

async function registrarDomains(target: CloudflareTarget): Promise<Record<string, unknown>[]> {
  const items: Record<string, unknown>[] = [];
  let cursor = "";
  for (let page = 0; page < 20; page++) {
    const payload = await granted(target, ACCESS_GRANT, (token) => cloudflarePayload(token, `accounts/${target.account}/registrar/registrations${cursor ? `?per_page=50&cursor=${encodeURIComponent(cursor)}` : "?per_page=50"}`));
    items.push(...(Array.isArray(payload.result) ? payload.result.map(record) : []));
    const info = record(payload.result_info);
    const next = text(info.cursor) || text(record(info.cursors).after);
    if (!next || next === cursor) return items;
    cursor = next;
  }
  return items;
}

async function domainCheck(target: CloudflareTarget, domain: string): Promise<Record<string, unknown>> {
  const checked = record(await granted(target, ACCESS_GRANT, (token) => cloudflare(token, `accounts/${target.account}/registrar/domain-check`, { method: "POST", json: { domains: [domain] }, timeoutMs: 20_000 })));
  return record((Array.isArray(checked.domains) ? checked.domains : [])[0]);
}

type ZonePlan = {
  target: CloudflareTarget; zone: { id: string; name: string }; grant: string; preview: Record<string, string>; previous: unknown;
  request?: { path: string; method: "POST" | "PATCH" | "DELETE"; json?: Record<string, unknown> };
  result: (response?: Record<string, unknown>) => string;
};

async function zoneSetting(credentials: Credentials, input: Record<string, string>) {
  const { target, zone } = await exactZone(credentials, input);
  const path = `zones/${zone.id}/settings/${input.setting}`;
  const current = record(await granted(target, ZONE_GRANT, token => cloudflare(token, path)));
  if (current.id !== input.setting || !["on", "off"].includes(text(current.value)) || typeof current.editable !== "boolean") {
    throw new ProviderRequestError(502, "Cloudflare did not confirm the requested zone setting");
  }
  return { target, zone, path, current };
}

async function settingChange(credentials: Credentials, input: Record<string, string>): Promise<ZonePlan> {
  const { target, zone, path, current } = await zoneSetting(credentials, input);
  const planned = cf_setting_plan_change(shieldJson({ setting: input.setting, value: input.value, path, current }).json);
  if (!planned.ok) throw new ProviderRequestError(planned.status, planned.error);
  const plan = JSON.parse(planned.payload_json) as { change: boolean; previous: unknown; preview: Record<string, string>; request?: ZonePlan["request"] };
  return {
    target, zone, grant: ZONE_GRANT, previous: plan.previous, preview: plan.preview, request: plan.request,
    result(response) {
      const confirmed = cf_setting_confirm_result(zone.name, input.setting!, input.value!, plan.change, shieldJson(response ?? {}).json);
      if (!confirmed.ok) throw new ProviderRequestError(confirmed.status, confirmed.error);
      return confirmed.payload_json;
    },
  };
}

async function dnsChange(operation: "update" | "upsert" | "delete", credentials: Credentials, input: Record<string, string>): Promise<ZonePlan> {
  const { target, zone } = await exactZone(credentials, input);
  const path = `zones/${zone.id}/dns_records`;
  const query = new URLSearchParams({ name: recordName(zone.name, input.name!), type: input.type! });
  const matches = await granted(target, ACCESS_GRANT, token => cloudflareList(token, `${path}?${query}`, 100));
  const { json, shielded } = shieldJson({ operation, zoneId: zone.id, zoneName: zone.name, type: input.type, name: input.name, id: input.id ?? "", change: input.change ?? "", matches });
  const planned = cf_dns_plan_change(json);
  if (!planned.ok) throw new ProviderRequestError(planned.status, planned.error);
  const plan = unshieldValue(JSON.parse(planned.payload_json) as {
    previous: unknown; preview: Record<string, string>; change: boolean; hasCurrent: boolean; currentId: string; fqdn: string; label: string; request?: ZonePlan["request"];
  }, shielded);
  return {
    target, zone, grant: ACCESS_GRANT, previous: plan.previous, preview: plan.preview, request: plan.request,
    result(response) {
      const confirmed = cf_dns_confirm_result(shieldJson({
        deleting: operation === "delete", change: plan.change, hasCurrent: plan.hasCurrent,
        currentId: plan.currentId, inputId: input.id ?? "", label: plan.label, type: input.type, fqdn: plan.fqdn, response: response ?? {},
      }).json);
      if (!confirmed.ok) throw new ProviderRequestError(confirmed.status, confirmed.error);
      return confirmed.payload_json;
    },
  };
}

function zoneWrite(parse: ConnectorAction["parse"], plan: (credentials: Credentials, input: Record<string, string>) => Promise<ZonePlan>): ConnectorAction {
  const resolve = async (credentials: Credentials, input: Record<string, string>) => {
    const resolved = await plan(credentials, input);
    return { ...resolved, snapshot: await sha256Hex(JSON.stringify([resolved.target.account, resolved.zone.id, resolved.previous, resolved.request])) };
  };
  return {
    effect: "write", requires: CF_REQUIRES, parse,
    async prepare({ credentials }, input) {
      const { target, zone, preview, snapshot } = await resolve(credentials, input);
      return { ...input, account: target.account, snapshot, preview: JSON.stringify({ account: target.account, zone: zone.name, ...preview }) };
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

function accountListAction(action: string, kind: string, urlSuffix: string, fetchItems: (target: CloudflareTarget) => Promise<Record<string, unknown>[]>): ConnectorAction {
  return {
    effect: "read", requires: CF_REQUIRES, parse: parseAction(action),
    async execute({ credentials }, input) {
      const target = await cloudflareTarget(credentials, input.account);
      const { json, shielded } = shieldJson({ targetName: target.name, items: await fetchItems(target) });
      return { summary: unshieldValue(cf_format_list_response(kind, json), shielded), url: `https://dash.cloudflare.com/${target.account}${urlSuffix}` };
    },
  };
}

export const CLOUDFLARE_ACTIONS: Record<string, ConnectorAction> = {
  list_accounts: {
    effect: "read", requires: CF_REQUIRES, parse: parseAction("list_accounts"),
    async execute({ credentials }) {
      const { targets: reached, refused } = await reach(credentials);
      if (!reached.length && refused) throw new ProviderRequestError(403, `Cloudflare refused every connected login: ${refused}`);
      const { json, shielded } = shieldJson({ items: reached.map(t => ({ account: t.account, name: t.name })), defaultAccountId: credentials.accountId ?? "", refused: refused ?? "" });
      return { summary: unshieldValue(cf_format_list_response("accounts", json), shielded) };
    },
  },
  query_logs: {
    effect: "read", requires: CF_REQUIRES, parse: parseAction("query_logs"),
    async execute({ credentials }, input) {
      const target = await cloudflareTarget(credentials, input.account), minutes = Number(input.minutes);
      const body = JSON.parse(cf_build_query_logs_body(input.script!, input.level!, minutes, Date.now())) as Record<string, unknown>;
      const { json, shielded } = shieldJson(record(await cloudflare(target.token, `accounts/${target.account}/workers/observability/telemetry/query`, { method: "POST", json: body })));
      return unshieldValue(JSON.parse(cf_format_query_logs(input.script!, target.account, input.level!, minutes, json)) as ConnectorActionResult, shielded);
    },
  },
  list_deployments: {
    effect: "read", requires: CF_REQUIRES, parse: parseAction("list_deployments"),
    async execute({ credentials }, input) {
      const target = await cloudflareTarget(credentials, input.account);
      const { json, shielded } = shieldJson(await deployments(target, input.script!));
      return unshieldValue(JSON.parse(cf_format_deployments(input.script!, target.account, json)) as ConnectorActionResult, shielded);
    },
  },
  rollback: {
    effect: "write", requires: CF_REQUIRES, parse: parseAction("rollback"),
    async execute({ credentials }, input) {
      const target = await cloudflareTarget(credentials, input.account);
      const planned = cf_plan_rollback(input.script!, target.account, input.version ?? "", input.reason ?? "", shieldJson(await deployments(target, input.script!)).json);
      if (!planned.ok) throw new ProviderRequestError(planned.status, planned.error);
      const { body, summary, url } = JSON.parse(planned.payload_json) as { body: Record<string, unknown>; summary: string; url: string };
      await cloudflare(target.token, `accounts/${target.account}/workers/scripts/${input.script}/deployments`, { method: "POST", json: body });
      return { summary, url };
    },
  },
  list_databases: accountListAction("list_databases", "databases", "/workers/d1", (t) => granted(t, D1_GRANT, (tok) => cloudflareList(tok, `accounts/${t.account}/d1/database`, 100))),
  query_database: {
    effect: "read", requires: CF_REQUIRES, parse: parseAction("query_database"),
    async execute({ credentials }, input) {
      const target = await cloudflareTarget(credentials, input.account);
      const { database, result } = await granted(target, D1_GRANT, async (token) => {
        const found = await databaseId(target, token, input.database!);
        return { database: found, result: await cloudflare(token, `accounts/${target.account}/d1/database/${found.id}/query`, { method: "POST", json: { sql: input.sql }, timeoutMs: D1_QUERY_TIMEOUT_MS }) };
      });
      const { json, shielded } = shieldJson({ account: target.account, databaseId: database.id, databaseName: database.name, result });
      return unshieldValue(JSON.parse(cf_format_d1_query(json)) as ConnectorActionResult, shielded);
    },
  },
  list_zones: accountListAction("list_zones", "zones", "", (t) => granted(t, ACCESS_GRANT, (tok) => cloudflareList(tok, `zones?account.id=${t.account}`, 100))),
  create_zone: {
    effect: "write", requires: CF_REQUIRES, parse: parseAction("create_zone"),
    async execute({ credentials }, input) {
      const target = await cloudflareTarget(credentials, input.account);
      const existing = (await zonesNamed(target, input.domain!)).find((z) => text(z.name).toLowerCase() === input.domain);
      if (existing) return { summary: `${input.domain} already has zone ${text(existing.id)}`, url: `https://dash.cloudflare.com/${target.account}/${text(existing.id)}` };
      const created = record(await granted(target, ACCESS_GRANT, (tok) => cloudflare(tok, "zones", { method: "POST", json: { name: input.domain, account: { id: target.account }, type: "full" } })));
      return { summary: `Created zone ${text(created.name) || input.domain} ${text(created.id)}`, url: `https://dash.cloudflare.com/${target.account}/${text(created.id)}` };
    },
  },
  update_dns: zoneWrite(parseAction("update_dns"), (c, i) => dnsChange("update", c, i)),
  upsert_dns: zoneWrite(parseAction("upsert_dns"), (c, i) => dnsChange("upsert", c, i)),
  delete_dns: zoneWrite(parseAction("delete_dns"), (c, i) => dnsChange("delete", c, i)),
  read_zone_setting: {
    effect: "read", requires: CF_REQUIRES, parse: parseAction("read_zone_setting"),
    async execute({ credentials }, input) {
      const { current, zone } = await zoneSetting(credentials, input);
      return { summary: `${zone.name} ${input.setting} = ${current.value} (editable=${current.editable})`, data: { zone: zone.name, setting: input.setting, value: current.value, editable: current.editable } };
    },
  },
  update_zone_setting: zoneWrite(parseAction("update_zone_setting"), settingChange),
  list_dns: {
    effect: "read", requires: CF_REQUIRES, parse: parseAction("list_dns"),
    async execute({ credentials }, input) {
      const { target, zone } = await hostedZone(credentials, input.account, input.domain!);
      const filter = input.type ? `?type=${input.type}&name=${encodeURIComponent(recordName(zone.name, input.name!))}` : "";
      const { json, shielded } = shieldJson({ zoneName: zone.name, items: await granted(target, ACCESS_GRANT, (tok) => cloudflareList(tok, `zones/${zone.id}/dns_records${filter}`, 100)) });
      return { summary: unshieldValue(cf_format_list_response("dns", json), shielded), url: `https://dash.cloudflare.com/${target.account}/${zone.id}/dns/records` };
    },
  },
  put_dns: {
    effect: "write", requires: CF_REQUIRES, parse: parseAction("put_dns"),
    async execute({ credentials }, input) {
      const { target, zone } = await hostedZone(credentials, input.account, input.domain!);
      const fqdn = recordName(zone.name, input.name!);
      const listed = await granted(target, ACCESS_GRANT, (tok) => cloudflareList(tok, `zones/${zone.id}/dns_records?type=${input.type}&name=${encodeURIComponent(fqdn)}`, 100));
      const planned = cf_plan_put_dns(shieldJson({ account: target.account, zoneId: zone.id, zoneName: zone.name, type: input.type, name: input.name, content: input.content, proxied: input.proxied === "1", listed }).json);
      if (!planned.ok) throw new ProviderRequestError(planned.status, planned.error);
      const plan = JSON.parse(planned.payload_json) as { exists: boolean; body?: Record<string, unknown>; summary: string; url: string };
      if (!plan.exists) await granted(target, ACCESS_GRANT, (tok) => cloudflare(tok, `zones/${zone.id}/dns_records`, { method: "POST", json: plan.body }));
      return { summary: plan.summary, url: plan.url };
    },
  },
  list_domains: accountListAction("list_domains", "domains", "/domains/registrations", registrarDomains),
  check_domain: {
    effect: "read", requires: CF_REQUIRES, parse: parseAction("check_domain"),
    async execute({ credentials }, input) {
      const target = await cloudflareTarget(credentials, input.account);
      const { json, shielded } = shieldJson(await domainCheck(target, input.domain!));
      return { summary: unshieldValue(cf_format_domain_check(input.domain!, json), shielded), url: `https://dash.cloudflare.com/${target.account}/domains/registrations` };
    },
  },
  register_domain: {
    effect: "write", requires: CF_REQUIRES, parse: parseAction("register_domain"),
    async execute({ credentials }, input) {
      const target = await cloudflareTarget(credentials, input.account);
      const planned = cf_plan_register_domain(input.domain!, shieldJson(await domainCheck(target, input.domain!)).json);
      if (!planned.ok) throw new ProviderRequestError(planned.status, planned.error);
      const { cost, renewal, currency } = JSON.parse(planned.payload_json) as { cost: string; renewal: string; currency: string };
      const created = record(await granted(target, ACCESS_GRANT, (tok) => cloudflare(tok, `accounts/${target.account}/registrar/registrations`, { method: "POST", json: { domain_name: input.domain, auto_renew: true }, timeoutMs: 25_000 })));
      const formatted = cf_format_register_domain(input.domain!, cost, renewal, currency, shieldJson(created).json);
      if (!formatted.ok) throw new ProviderRequestError(formatted.status, formatted.error);
      return { summary: formatted.payload_json, url: `https://dash.cloudflare.com/${target.account}/domains/registrations` };
    },
  },
  list_workers: accountListAction("list_workers", "workers", "/workers/overview", (t) => granted(t, ACCESS_GRANT, (tok) => cloudflareList(tok, `accounts/${t.account}/workers/scripts`, 100))),
  list_worker_secrets: {
    effect: "read", requires: CF_REQUIRES, parse: parseAction("list_worker_secrets"),
    async execute({ credentials }, input) {
      const target = await cloudflareTarget(credentials, input.account);
      const listed = await granted(target, WORKERS_GRANT, (tok) => cloudflare(tok, `accounts/${target.account}/workers/scripts/${encodeURIComponent(input.script!)}/secrets`));
      const { json, shielded } = shieldJson({ script: input.script, items: Array.isArray(listed) ? listed : [] });
      return { summary: unshieldValue(cf_format_list_response("worker_secrets", json), shielded), url: dashboard(target.account, input.script!, "settings") };
    },
  },
  put_worker_secret: {
    effect: "write", requires: CF_REQUIRES, parse: parseAction("put_worker_secret"),
    async execute({ credentials }, input) {
      const target = await cloudflareTarget(credentials, input.account);
      await granted(target, WORKERS_GRANT, (tok) => cloudflare(tok, `accounts/${target.account}/workers/scripts/${encodeURIComponent(input.script!)}/secrets`, { method: "PUT", json: { name: input.name, text: input.value, type: "secret_text" } }));
      return { summary: `Set secret ${input.name} on Worker ${input.script} (${input.value!.length} chars).`, url: dashboard(target.account, input.script!, "settings") };
    },
  },
  attach_domain: {
    effect: "write", requires: CF_REQUIRES, parse: parseAction("attach_domain"),
    async execute({ credentials }, input) {
      const { target, zone } = await hostedZone(credentials, input.account, input.domain!);
      const attached = record(await granted(target, ACCESS_GRANT, (tok) => cloudflare(tok, `accounts/${target.account}/workers/domains`, { method: "PUT", json: { hostname: input.domain, service: input.worker, environment: "production", enabled: true, zone_id: zone.id, zone_name: zone.name } })));
      return { summary: `Attached ${text(attached.hostname) || input.domain} to ${text(attached.service) || input.worker}`, url: dashboard(target.account, input.worker!, "domains") };
    },
  },
  send_email: {
    effect: "write", requires: CF_REQUIRES, parse: parseAction("send_email"),
    async prepare({ credentials }, input) {
      const target = await cloudflareTarget(credentials, input.account);
      return { ...input, account: target.account, accountName: oneLine(target.name, 80) };
    },
    async execute({ credentials, authorizeWrite }, input) {
      const target = await cloudflareTarget(credentials, input.account);
      await authorizeWrite?.();
      const sent = record(await granted(target, EMAIL_SENDING_GRANT, (tok) => cloudflare(tok, `accounts/${target.account}/email/sending/send`, {
        method: "POST", json: { from: input.from, to: input.to, ...(input.replyTo ? { reply_to: input.replyTo } : {}), subject: input.subject, text: input.body },
      })));
      const res = cf_format_send_email_result(input.from!, input.to!, shieldJson(sent).json);
      if (!res.ok) throw new ProviderRequestError(res.status, res.error);
      return { summary: res.payload_json, url: `https://dash.cloudflare.com/${target.account}/email/sending` };
    },
  },
};
