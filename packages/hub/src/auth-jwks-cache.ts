import { importJWK } from "jose";
import type { QueryResultRow } from "pg";
import { cacheEntryAlive, cacheEvictCount } from "@xmatrix/core-mbt";
import { classifyDatabaseErrorCode } from "@xmatrix/db";

import { authAuthority, authPostgresTransaction, requireAuthD1 } from "./auth-authority";
import { stablePostgresCacheKey } from "./postgres-cache-key";
import { retryablePostgresFailure } from "./postgres-error-classification";
import type { Env } from "./types";

const BETTER_AUTH_PUBLIC_KEY_CACHE_TTL_MS = 5 * 60_000;
/**
 * An already-imported public key for an existing `kid` stays usable as a
 * bounded fallback when a 5-minute refresh hits a transient PostgreSQL /
 * Hyperdrive outage (HUB-FS). An answered `null` row still evicts it at once.
 */
const BETTER_AUTH_PUBLIC_KEY_STALE_GRACE_MS = 60 * 60_000;
const BETTER_AUTH_PUBLIC_KEY_OUTAGE_BACKOFF_MS = 15_000;
const BETTER_AUTH_PUBLIC_KEY_CACHE_MAX_ENTRIES = 8;

type BetterAuthJwksRow = {
  id: string;
  publicKey: string;
};

type BetterAuthPublicKey = Awaited<ReturnType<typeof importJWK>>;

type CachedPublicKeyEntry = {
  key: BetterAuthPublicKey;
  freshUntil: number;
  staleUntil: number;
};

const publicKeysByDatabase = new WeakMap<object, Map<string, CachedPublicKeyEntry>>();
const publicKeysByConnection = new Map<string, Map<string, CachedPublicKeyEntry>>();

/** @testonly */
export function clearBetterAuthPublicKeyCache(): void {
  publicKeysByConnection.clear();
}

function storeCachedKey(
  cache: Map<string, CachedPublicKeyEntry>,
  kid: string,
  entry: CachedPublicKeyEntry,
): void {
  cache.delete(kid);
  cache.set(kid, entry);
  let toEvict = cacheEvictCount(cache.size, BETTER_AUTH_PUBLIC_KEY_CACHE_MAX_ENTRIES);
  for (const oldest of cache.keys()) {
    if (toEvict <= 0) break;
    cache.delete(oldest);
    toEvict -= 1;
  }
}

/**
 * Cache only imported public verification keys (never unsettled promises,
 * HUB-DJ). JWT claims and verification results remain request-local, so every
 * token still receives a full signature, issuer, audience, and expiry check.
 * A missing key is not kept (and evicts any stale entry), so rotated/removed
 * keys take effect immediately once the database answers; a cold-cache read
 * failure propagates fail-closed, while a refresh hitting a transient
 * PostgreSQL outage falls back to the previously verified key within the
 * bounded stale grace window (HUB-FS).
 */
export async function getBetterAuthPublicKey(
  env: Env,
  kid: string,
  options?: { now?: () => number },
): Promise<BetterAuthPublicKey | null> {
  const nowFn = options?.now ?? Date.now;
  const connectionKey = authAuthority(env) === "postgres"
    ? stablePostgresCacheKey(env.RELAY_POSTGRES, env.RELAY_POSTGRES_SHARD_ID)
    : undefined;
  let cache: Map<string, CachedPublicKeyEntry> | undefined;
  if (connectionKey) {
    cache = publicKeysByConnection.get(connectionKey);
    if (!cache) {
      if (publicKeysByConnection.size >= 16) publicKeysByConnection.clear();
      cache = new Map();
      publicKeysByConnection.set(connectionKey, cache);
    }
  } else {
    const database = authorityCacheKey(env);
    cache = publicKeysByDatabase.get(database);
    if (!cache) {
      cache = new Map();
      publicKeysByDatabase.set(database, cache);
    }
  }

  const now = nowFn();
  const existing = cache.get(kid);
  if (existing && cacheEntryAlive(existing.freshUntil, now)) {
    cache.delete(kid);
    cache.set(kid, existing);
    return existing.key;
  }

  try {
    const key = await loadBetterAuthPublicKey(env, kid);
    const settledAt = nowFn();
    if (key === null) {
      cache.delete(kid);
      return null;
    }
    storeCachedKey(cache, kid, {
      key,
      freshUntil: settledAt + BETTER_AUTH_PUBLIC_KEY_CACHE_TTL_MS,
      staleUntil: settledAt + BETTER_AUTH_PUBLIC_KEY_STALE_GRACE_MS,
    });
    return key;
  } catch (error) {
    const failedAt = nowFn();
    if (
      existing &&
      cacheEntryAlive(existing.staleUntil, failedAt) &&
      retryablePostgresFailure(error)
    ) {
      storeCachedKey(cache, kid, {
        key: existing.key,
        freshUntil: Math.min(existing.staleUntil, failedAt + BETTER_AUTH_PUBLIC_KEY_OUTAGE_BACKOFF_MS),
        staleUntil: existing.staleUntil,
      });
      console.warn("Serving cached Better Auth JWKS public key during PostgreSQL outage", {
        code: classifyDatabaseErrorCode(error),
      });
      return existing.key;
    }
    if (existing && !cacheEntryAlive(existing.staleUntil, failedAt)) {
      cache.delete(kid);
    }
    throw error;
  }
}

async function loadBetterAuthPublicKey(
  env: Env,
  kid: string,
): Promise<BetterAuthPublicKey | null> {
  // A failed read propagates: an outage is not an unknown key, and answering
  // it as one would sign every client out while the database is down.
  let row: BetterAuthJwksRow | null;
  if (authAuthority(env) === "d1") {
    row = await requireAuthD1(env)
      .prepare('SELECT "id", "publicKey" FROM "jwks" WHERE "id" = ?')
      .bind(kid)
      .first<BetterAuthJwksRow>();
  } else {
    row = await authPostgresTransaction(env, "auth.jwks.read", async (transaction) => {
      const rows = await transaction.query<QueryResultRow & BetterAuthJwksRow>({
        name: "auth_jwks_read_v1",
        text: `SELECT id, public_key AS "publicKey" FROM control.auth_jwks WHERE id = $1 LIMIT 1`,
        values: [kid], maxRows: 1,
      });
      return rows[0] ?? null;
    }, { statement: "single_read" });
  }
  if (!row) return null;
  return importJWK(JSON.parse(row.publicKey) as JsonWebKey, "ES256");
}

function authorityCacheKey(env: Env): object {
  return authAuthority(env) === "postgres"
    ? env.RELAY_POSTGRES ?? env
    : env.AUTH_DB ?? env;
}
