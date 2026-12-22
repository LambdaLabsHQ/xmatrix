import type { Env } from "../types";
import { parseAccountList, serializeAccountList, type AccountListField } from "./account-list";
import { connectorCredentialRepository } from "./credentials";
import { ProviderRequestError } from "./http";

export interface CloudflareAccountRef { id: string; name: string }
export interface CloudflareLoginView { id: string; accounts: CloudflareAccountRef[]; connectedBy: string; connectedAt: string }
export interface CloudflareLogin extends CloudflareLoginView { accessToken: string; refreshToken: string; expiresAt: number }

const LOGINS: AccountListField = {
  providerId: "cloudflare", field: "logins",
  invalid: { status: 502, message: "the stored Cloudflare logins are unreadable; reconnect Cloudflare" },
};
const ACCOUNT_NAME = 200;
const UUID = /^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/u;
const ACCOUNT = /^[a-f0-9]{32}$/u;
const TOKEN = /^[\x21-\x7e]{1,2048}$/u;
const ACTOR = /^[A-Za-z0-9_.:-]{1,128}$/u;

function account(value: unknown): CloudflareAccountRef | undefined {
  const { id, name } = (value ?? {}) as Record<string, unknown>;
  return typeof id === "string" && ACCOUNT.test(id) && typeof name === "string" && name.length <= ACCOUNT_NAME ? { id, name } : undefined;
}

export function parseCloudflareLogins(value: string | undefined): CloudflareLogin[] {
  return parseAccountList(LOGINS, value, login => {
    const accounts = Array.isArray(login.accounts) ? login.accounts.map(account) : [];
    if (
      typeof login.id !== "string" || !UUID.test(login.id)
      || typeof login.accessToken !== "string" || !TOKEN.test(login.accessToken)
      || typeof login.refreshToken !== "string" || !TOKEN.test(login.refreshToken)
      || !Number.isSafeInteger(login.expiresAt) || Number(login.expiresAt) <= 0
      || !Array.isArray(login.accounts) || accounts.some(i => !i)
      || typeof login.connectedBy !== "string" || !ACTOR.test(login.connectedBy)
      || typeof login.connectedAt !== "string" || Number.isNaN(Date.parse(login.connectedAt))
    ) return undefined;
    return {
      id: login.id, accessToken: login.accessToken, refreshToken: login.refreshToken,
      expiresAt: Number(login.expiresAt), accounts: accounts as CloudflareAccountRef[],
      connectedBy: login.connectedBy, connectedAt: login.connectedAt,
    };
  }, login => login.id);
}

export function serializeCloudflareLogins(logins: readonly CloudflareLogin[]): string | null {
  const value = serializeAccountList(LOGINS, logins.map(l => ({
    id: l.id, accessToken: l.accessToken, refreshToken: l.refreshToken, expiresAt: l.expiresAt,
    connectedBy: l.connectedBy, connectedAt: l.connectedAt,
    accounts: l.accounts.map(({ id, name }) => ({ id, name: name.slice(0, ACCOUNT_NAME) })),
  })), "Cloudflare logins");
  if (value) parseCloudflareLogins(value);
  return value;
}

export const cloudflareLoginViews = (logins: readonly CloudflareLogin[]): CloudflareLoginView[] =>
  logins.map(({ id, accounts, connectedBy, connectedAt }) => ({ id, accounts, connectedBy, connectedAt }));

const sameAccounts = (left: readonly CloudflareAccountRef[], right: readonly CloudflareAccountRef[]) =>
  left.length === right.length && left.every(item => right.some(other => other.id === item.id));

export function addCloudflareLogin(
  stored: Readonly<Record<string, string>>,
  grant: {
    accessToken: string; refreshToken: string; expiresAt: number; accounts: CloudflareAccountRef[];
    legacyAccounts?: CloudflareAccountRef[]; actorUserId: string; now?: Date;
  },
): Record<string, string | null> {
  if (!grant.refreshToken) throw new ProviderRequestError(400, "Cloudflare did not issue a refresh token; restart Connect");
  if (!grant.accounts.length) throw new ProviderRequestError(403, "This Cloudflare login reaches no account");
  const at = (grant.now ?? new Date()).toISOString();
  const current = parseCloudflareLogins(stored.logins);
  const legacy = stored.oauthToken && stored.oauthRefreshToken
    ? [{
      id: crypto.randomUUID(), accessToken: stored.oauthToken, refreshToken: stored.oauthRefreshToken,
      expiresAt: Number(stored.oauthExpiresAt) || 1, accounts: grant.legacyAccounts ?? [], connectedBy: "unknown", connectedAt: at,
    }] : [];
  const login: CloudflareLogin = {
    id: crypto.randomUUID(), accessToken: grant.accessToken, refreshToken: grant.refreshToken,
    expiresAt: grant.expiresAt, accounts: grant.accounts, connectedBy: grant.actorUserId, connectedAt: at,
  };
  const kept = [...current, ...legacy].filter(item => !sameAccounts(item.accounts, login.accounts));
  const first = !current.length && !legacy.length;
  return {
    logins: serializeCloudflareLogins([...kept, login]),
    oauthToken: null, oauthRefreshToken: null, oauthExpiresAt: null,
    ...(first && !stored.accountId && grant.accounts.length === 1 ? { accountId: grant.accounts[0]!.id } : {}),
  };
}

export async function listCloudflareLogins(env: Env, input: { spaceId: string; actorUserId: string }): Promise<CloudflareLoginView[]> {
  const stored = await connectorCredentialRepository(env).resolveForAdmin({
    requestId: crypto.randomUUID(), spaceId: input.spaceId, providerId: "cloudflare", actorUserId: input.actorUserId,
  });
  return cloudflareLoginViews(parseCloudflareLogins(stored?.values.logins));
}

export async function removeCloudflareLogin(env: Env, input: { spaceId: string; actorUserId: string; id: string }): Promise<CloudflareLoginView[]> {
  const repository = connectorCredentialRepository(env);
  const stored = await repository.resolveForAdmin({
    requestId: crypto.randomUUID(), spaceId: input.spaceId, providerId: "cloudflare", actorUserId: input.actorUserId,
  });
  const logins = parseCloudflareLogins(stored?.values.logins), next = logins.filter(l => l.id !== input.id);
  if (!stored || next.length === logins.length) throw new ProviderRequestError(404, "That Cloudflare login is not connected");
  await repository.put({
    requestId: crypto.randomUUID(), spaceId: input.spaceId, providerId: "cloudflare", actorUserId: input.actorUserId,
    fields: { logins: serializeCloudflareLogins(next) }, expectedGrant: stored, policy: { allowed: ["logins"] }, at: new Date().toISOString(),
  });
  return cloudflareLoginViews(next);
}
