import { DurableObject } from "cloudflare:workers";

import {
  ALLOWANCE_RULES,
  consumeDurableWindowQuotas,
  TokenBucket,
  type AllowanceClass,
} from "./request-allowance";
import type { Env } from "./types";

const QUOTA_STORAGE_KEY = "quota:timestamps";
const CLAIM_STORAGE_PREFIX = "claim:";
const MAX_CLAIM_TTL_MS = 7 * 24 * 60 * 60_000;

/**
 * One counted key's allowance (request-allowance.ts). Per-minute buckets live in
 * memory; classes with `durableQuotas` (such as `doc_ai_setup` daily/weekly caps)
 * and atomic once-per-message claims persist in Durable Object storage across evictions.
 */
export class RelayRequestAllowance extends DurableObject<Env> {
  private bucket: TokenBucket | undefined;
  private readonly claims = new Map<string, number>();

  async take(rateClass: AllowanceClass): Promise<number> {
    const now = Date.now();
    const rule = ALLOWANCE_RULES[rateClass];
    this.bucket ??= new TokenBucket(rule, now);
    if (rule.durableQuotas?.length) {
      const stored = (await this.ctx.storage.get<number[]>(QUOTA_STORAGE_KEY)) ?? [];
      const quotaCheck = consumeDurableWindowQuotas(stored, rule.durableQuotas, now);
      if (quotaCheck.waitSeconds > 0) return quotaCheck.waitSeconds;
      const burstWait = this.bucket.take(now);
      if (burstWait > 0) return burstWait;
      await this.ctx.storage.put(QUOTA_STORAGE_KEY, quotaCheck.next);
      return 0;
    }
    return this.bucket.take(now);
  }

  /**
   * Atomically claims `claimKey` once for `ttlMs`, scheduling a DO alarm to
   * garbage-collect expired claim storage entries automatically.
   * Reserves synchronously in memory before awaiting storage so concurrent RPCs
   * for the same key cannot both succeed while storage I/O is in flight.
   */
  async claimOnce(claimKey: string, ttlMs = 15 * 60_000): Promise<boolean> {
    const now = Date.now();
    const memExpires = this.claims.get(claimKey);
    if (memExpires !== undefined && memExpires > now) return false;
    const boundedTtl = Math.max(1_000, Math.min(ttlMs, MAX_CLAIM_TTL_MS));
    const expiresAt = now + boundedTtl;
    this.claims.set(claimKey, expiresAt);
    const storageKey = `${CLAIM_STORAGE_PREFIX}${claimKey}`;
    try {
      const stored = await this.ctx.storage.get<number>(storageKey);
      if (typeof stored === "number" && stored > now) {
        this.claims.set(claimKey, stored);
        return false;
      }
      await this.ctx.storage.put(storageKey, expiresAt);
      const currentAlarm = await this.ctx.storage.getAlarm();
      if (currentAlarm === null || currentAlarm > expiresAt) {
        await this.ctx.storage.setAlarm(expiresAt);
      }
      return true;
    } catch (error) {
      this.claims.delete(claimKey);
      throw error;
    }
  }

  async releaseClaim(claimKey: string): Promise<void> {
    this.claims.delete(claimKey);
    await this.ctx.storage.delete(`${CLAIM_STORAGE_PREFIX}${claimKey}`);
  }

  /** Garbage-collects expired claim records so finished messages never accumulate DO storage. */
  async alarm(): Promise<void> {
    const now = Date.now();
    const entries = await this.ctx.storage.list<number>({ prefix: CLAIM_STORAGE_PREFIX });
    const expiredKeys: string[] = [];
    let nextExpiry: number | null = null;
    for (const [storageKey, expiresAt] of entries) {
      const claimKey = storageKey.slice(CLAIM_STORAGE_PREFIX.length);
      if (typeof expiresAt !== "number" || expiresAt <= now) {
        expiredKeys.push(storageKey);
        this.claims.delete(claimKey);
      } else if (nextExpiry === null || expiresAt < nextExpiry) {
        nextExpiry = expiresAt;
      }
    }
    if (nextExpiry !== null) {
      if (expiredKeys.length > 0) await this.ctx.storage.delete(expiredKeys);
      await this.ctx.storage.setAlarm(nextExpiry);
    } else if (expiredKeys.length > 0) {
      // Claim-only DOs hold no quota timestamps; deleteAll reclaims the SQLite storage cleanly.
      const hasQuota = (await this.ctx.storage.get(QUOTA_STORAGE_KEY)) !== undefined;
      if (hasQuota) await this.ctx.storage.delete(expiredKeys);
      else await this.ctx.storage.deleteAll();
    }
  }
}
