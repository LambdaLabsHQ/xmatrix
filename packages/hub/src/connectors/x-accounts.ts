import { ControlError } from "@xmatrix/db";
import type { Env } from "../types";
import { getAppConnection, upsertAppConnection } from "../apps";
import { retryablePostgresFailure } from "../postgres-error-classification";
import { upstreamMeter } from "../usage-cost-metering";
import { parseAccountList, serializeAccountList, type AccountListField } from "./account-list";
import { connectorCredentialRepository } from "./credentials";
import { ProviderRequestError } from "./http";
import { verifyXCredentials, type XOAuth1Credentials } from "./x-oauth1";

/** Each account holds its own BYO X Developer App OAuth 1.0a keys inside the encrypted envelope. */
export interface XAccountView { id: string; username: string; generation: string }
export interface RetiredXAccountView { id: string; username: string }
export interface RetiredXAccount extends RetiredXAccountView { ownerUserId: string }
export interface XAccount extends XAccountView, XOAuth1Credentials {
  ownerUserId: string;
  needsReconnect?: boolean;
}
export type XAdsMethod = "GET" | "POST" | "PUT" | "DELETE";
export interface XActionCapability {
  accounts(): Promise<XAccountView[]>;
  retiredAccounts?(): Promise<RetiredXAccountView[]>;
  request(account: XAccountView, method: "GET" | "POST" | "DELETE", path: string,
    body?: Record<string, unknown>): Promise<Record<string, unknown>>;
  adsRequest?(account: XAccountView, method: XAdsMethod, path: string, body?: unknown): Promise<Record<string, unknown>>;
  reserveMedia?(maximumRequests: number): Promise<() => Promise<void>>;
  billingSummary?(): string;
}

const ID = /^[1-9][0-9]{0,19}$/u;
const USERNAME = /^[A-Za-z0-9_]{1,15}$/u;
const UUID = /^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/u;
const OWNER = /^[A-Za-z0-9_.:-]{1,128}$/u;
const KEY_TOKEN = /^[\x21-\x7e]{1,2048}$/u;
const X_ACCOUNTS: AccountListField = { providerId: "x", field: "accounts",
  invalid: { status: 409, message: "The X account list is invalid; reconnect X with your OAuth 1.0a keys" } };

type ParsedXEntry =
  | { kind: "oauth1"; account: XAccount }
  | { kind: "legacy_oauth2"; account: RetiredXAccount };

const isKeyToken = (v: unknown): v is string => typeof v === "string" && KEY_TOKEN.test(v);

export function validateXOAuth1Credentials(raw: Record<string, unknown>): XOAuth1Credentials {
  const apiKey = typeof raw.apiKey === "string" ? raw.apiKey.trim() : "";
  const apiSecret = typeof raw.apiSecret === "string" ? raw.apiSecret.trim() : "";
  const accessToken = typeof raw.accessToken === "string" ? raw.accessToken.trim() : "";
  const accessTokenSecret = typeof raw.accessTokenSecret === "string" ? raw.accessTokenSecret.trim() : "";
  if (!isKeyToken(apiKey) || !isKeyToken(apiSecret) || !isKeyToken(accessToken) || !isKeyToken(accessTokenSecret)) {
    throw new ProviderRequestError(400, "Provide valid API Key, API Secret, Access Token, and Access Token Secret");
  }
  return { apiKey, apiSecret, accessToken, accessTokenSecret };
}

/**
 * Parses stored BYO OAuth 1.0a accounts alongside retired OAuth 2.0 entries
 * from before the BYO cutover so callers can surface actionable reconnect
 * guidance without breaking fail-closed validation on malformed JSON.
 */
export function parseXAccountInventory(value: string | undefined): { accounts: XAccount[]; retired: RetiredXAccount[] } {
  const entries = parseAccountList<ParsedXEntry>(X_ACCOUNTS, value, (raw) => {
    if (typeof raw.id !== "string" || !ID.test(raw.id) ||
        typeof raw.username !== "string" || !USERNAME.test(raw.username) ||
        typeof raw.generation !== "string" || !UUID.test(raw.generation) ||
        typeof raw.ownerUserId !== "string" || !OWNER.test(raw.ownerUserId)) {
      return undefined;
    }
    if (raw.apiKey === undefined && isKeyToken(raw.clientId) && isKeyToken(raw.refreshToken)) {
      return {
        kind: "legacy_oauth2",
        account: { id: raw.id, username: raw.username, ownerUserId: raw.ownerUserId },
      };
    }
    if (!isKeyToken(raw.apiKey) || !isKeyToken(raw.apiSecret) ||
        !isKeyToken(raw.accessToken) || !isKeyToken(raw.accessTokenSecret) ||
        (raw.needsReconnect !== undefined && typeof raw.needsReconnect !== "boolean")) {
      return undefined;
    }
    return {
      kind: "oauth1",
      account: {
        id: raw.id,
        username: raw.username,
        generation: raw.generation,
        ownerUserId: raw.ownerUserId,
        apiKey: raw.apiKey,
        apiSecret: raw.apiSecret,
        accessToken: raw.accessToken,
        accessTokenSecret: raw.accessTokenSecret,
        ...(raw.needsReconnect !== undefined ? { needsReconnect: raw.needsReconnect } : {}),
      },
    };
  }, (entry) => entry.account.id);
  const accounts: XAccount[] = [];
  const retired: RetiredXAccount[] = [];
  for (const entry of entries) {
    if (entry.kind === "oauth1") accounts.push(entry.account);
    else retired.push(entry.account);
  }
  return { accounts, retired };
}

export function parseXAccounts(value: string | undefined): XAccount[] {
  return parseXAccountInventory(value).accounts;
}

export function xAccountFields(accounts: readonly XAccount[]): { accounts: string | null } {
  const value = serializeAccountList(X_ACCOUNTS, accounts, "X accounts");
  if (value) parseXAccounts(value);
  return { accounts: value };
}

/** Retry local grant persistence only; upstream provider requests stay outside this boundary. */
export async function retryXCredentialWrite<T>(operation: () => Promise<T>): Promise<T> {
  for (let attempt = 0; ; attempt++) {
    try {
      return await operation();
    } catch (error) {
      const retry = !(error instanceof ProviderRequestError) && (error instanceof ControlError
        ? error.code === "credential_changed" : retryablePostgresFailure(error));
      if (!retry || attempt === 7) throw error;
      const delay = Math.min(50 * 2 ** attempt, 500) + Math.floor(Math.random() * 50);
      await new Promise(resolve => setTimeout(resolve, delay));
    }
  }
}

/**
 * Verifies a Space admin's BYO OAuth 1.0a keys with X (`GET /2/users/me`) and
 * adds or updates that account in the Space's encrypted credential envelope.
 * Another member's account cannot be overwritten.
 */
export async function connectXAccount(env: Env, input: {
  spaceId: string;
  actorUserId: string;
  credentials: Record<string, unknown>;
  expectedAccountId?: string;
  expectedGeneration?: unknown;
}): Promise<ReturnType<typeof listXAccounts>> {
  const repository = connectorCredentialRepository(env);
  await repository.authorizeAdmin({ requestId: crypto.randomUUID(), spaceId: input.spaceId, actorUserId: input.actorUserId });
  // Only the owner of the selected, still-current grant may reuse its App keys.
  const { expectedGeneration, expectedAccountId, actorUserId, spaceId } = input;
  const selectedGrant = (accounts: readonly XAccount[]) => {
    const grant = accounts.find(a => a.id === expectedAccountId && a.generation === expectedGeneration);
    if (!grant) throw new ProviderRequestError(409, "The X account changed. Reload its account list.");
    if (grant.ownerUserId !== actorUserId) throw new ProviderRequestError(403, "This X account belongs to another Space member");
    return grant;
  };
  let raw = input.credentials;
  if (expectedGeneration !== undefined) {
    if (!expectedAccountId || typeof expectedGeneration !== "string" || !UUID.test(expectedGeneration)) {
      throw new ProviderRequestError(400, "Select an X account and its current authorization generation");
    }
    const stored = await repository.resolveForAdmin({ requestId: crypto.randomUUID(), spaceId, providerId: "x", actorUserId });
    const grant = selectedGrant(parseXAccounts(stored?.values.accounts));
    if (raw.apiKey === undefined && raw.apiSecret === undefined) {
      raw = { ...raw, apiKey: grant.apiKey, apiSecret: grant.apiSecret };
    }
  }
  const credentials = validateXOAuth1Credentials(raw);
  const meter = upstreamMeter(env, { spaceId, connector: "x", action: "connect" });
  const profile = await verifyXCredentials(credentials, expectedAccountId, meter);
  if (expectedGeneration === undefined) {
    const existing = await getAppConnection(env, { connectionId: `${spaceId}:x`, actorUserId })
      .catch((error: unknown) => { if (error instanceof ControlError && error.status === 404) return null; throw error; });
    if (!existing) {
      await upsertAppConnection(env, {
        commandId: `connector-x-init:${crypto.randomUUID()}`,
        spaceId, providerId: "x", actorUserId, body: { status: "disconnected" },
      });
    }
  }
  const account: XAccount = {
    id: profile.id,
    username: profile.username,
    generation: crypto.randomUUID(),
    ownerUserId: input.actorUserId,
    ...credentials,
  };
  await retryXCredentialWrite(async () => {
    const stored = await repository.resolveForAdmin({ requestId: crypto.randomUUID(), spaceId: input.spaceId,
      providerId: "x", actorUserId: input.actorUserId });
    const current = parseXAccounts(stored?.values.accounts);
    // Re-check after X verification and on every CAS retry, including a concurrent disconnect.
    if (expectedGeneration !== undefined) selectedGrant(current);
    const latest = stored ? { connectionVersion: stored.connectionVersion, credentialVersion: stored.version,
      connectionGeneration: stored.connectionGeneration } : await repository.installationSnapshot({ requestId: crypto.randomUUID(),
      spaceId: input.spaceId, providerId: "x", actorUserId: input.actorUserId });
    if (current.some(a => a.id === account.id && a.ownerUserId !== input.actorUserId)) {
      throw new ProviderRequestError(403, "This X account belongs to another Space member");
    }
    const kept = current.filter(a => a.id !== account.id);
    await repository.put({ requestId: crypto.randomUUID(), spaceId: input.spaceId, providerId: "x", actorUserId: input.actorUserId,
      fields: xAccountFields([...kept, account]), policy: { allowed: ["accounts"] }, at: new Date().toISOString(),
      expectedGrant: { connectionVersion: latest.connectionVersion, version: latest.credentialVersion,
        connectionGeneration: latest.connectionGeneration } });
  });
  return listXAccounts(env, { spaceId, actorUserId });
}

export async function listXAccounts(env: Env, input: { spaceId: string; actorUserId: string }) {
  const stored = await connectorCredentialRepository(env).resolveForAdmin({ requestId: crypto.randomUUID(),
    ...input, providerId: "x" });
  return parseXAccounts(stored?.values.accounts).map(a => ({ id: a.id, username: a.username, generation: a.generation,
    ownerUserId: a.ownerUserId, needsReconnect: a.needsReconnect === true }));
}

/** Forget exactly the inspected account generation; a late click cannot remove a new grant. */
export async function removeXAccount(env: Env, input: { spaceId: string; actorUserId: string; id: string; generation: string }) {
  const repository = connectorCredentialRepository(env);
  const stored = await repository.resolveForAdmin({ requestId: crypto.randomUUID(), ...input, providerId: "x" });
  const accounts = parseXAccounts(stored?.values.accounts);
  const account = accounts.find(a => a.id === input.id && a.generation === input.generation);
  if (!stored || !account) throw new ProviderRequestError(409, "The X account changed; reload its account list");
  await repository.put({ requestId: crypto.randomUUID(), spaceId: input.spaceId, providerId: "x", actorUserId: input.actorUserId,
    fields: xAccountFields(accounts.filter(a => a !== account)), expectedGrant: stored,
    policy: { allowed: ["accounts"] }, at: new Date().toISOString() });
  return listXAccounts(env, input);
}
